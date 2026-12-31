<?php

namespace App\Filament\Resources\Songs;

use App\Actions\Songbook\DeleteSong;
use App\Actions\Songbook\LookUpSongDetails;
use App\Actions\Songbook\MarkStandard;
use App\Actions\Songbook\MergeSongs;
use App\Actions\Songbook\UpdateSong;
use App\Filament\Resources\Refusal;
use App\Filament\Resources\SavedSince;
use App\Filament\Resources\Songs\Pages\ManageSongs;
use App\Models\Genre;
use App\Models\Part;
use App\Models\Song;
use BackedEnum;
use Filament\Actions\Action;
use Filament\Actions\ActionGroup;
use Filament\Actions\BulkAction;
use Filament\Actions\BulkActionGroup;
use Filament\Actions\EditAction;
use Filament\Forms\Components\Select;
use Filament\Forms\Components\TagsInput;
use Filament\Forms\Components\TextInput;
use Filament\Forms\Components\Toggle;
use Filament\Notifications\Notification;
use Filament\Resources\Resource;
use Filament\Schemas\Schema;
use Filament\Support\Icons\Heroicon;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Table;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use UnitEnum;

/**
 * Back office › Songs: the crowdsourced songbook. Merge duplicates, fix titles and artists, set a
 * song's usual parts, choose the standards, and see what actually gets played.
 */
class SongResource extends Resource
{
    protected static ?string $model = Song::class;

    protected static string|BackedEnum|null $navigationIcon = Heroicon::OutlinedBookOpen;

    protected static string|UnitEnum|null $navigationGroup = 'Songbook';

    protected static ?int $navigationSort = 1;

    protected static ?string $recordTitleAttribute = 'title';

    public static function form(Schema $schema): Schema
    {
        return $schema
            ->components([
                SavedSince::field(),
                TextInput::make('title')->required()->maxLength(200),
                TextInput::make('artist')->required()->maxLength(200),
                Toggle::make('is_standard')->label('Standard'),
                TextInput::make('year')
                    ->integer()
                    ->minValue(1900)
                    ->maxValue((int) date('Y') + 1)
                    ->helperText('When the song first came out. Found on Deezer; a change here is kept.'),
                TagsInput::make('genres')
                    ->suggestions(fn (): array => Genre::query()->orderBy('name')->pluck('name')->all())
                    ->helperText('Broad styles, most fitting first. Found on Deezer; a change here is kept.'),
                Select::make('usual_parts')
                    ->label('Usual parts')
                    ->helperText('What a set starts with for this song, in this order. Empty means the default parts.')
                    ->multiple()
                    ->options(fn (): array => Part::query()->where('is_active', true)->orderBy('position')->orderBy('name')->pluck('name', 'id')->all()),
            ])
            ->columns(1);
    }

    public static function table(Table $table): Table
    {
        return $table
            ->modifyQueryUsing(fn (Builder $query): Builder => $query->withPlays()->with(['usualParts']))
            ->defaultSort(fn (Builder $query): Builder => $query->orderByDesc('is_standard')->orderBy('title'))
            ->columns([
                TextColumn::make('title')
                    ->searchable(['title', 'artist'])
                    ->sortable()
                    ->weight('semibold')
                    ->description(fn (Song $record): string => $record->artist),
                TextColumn::make('kind')
                    ->label('')
                    ->state(fn (Song $record): array => $record->is_standard ? ['Standard'] : [])
                    ->badge()
                    ->color('primary'),
                TextColumn::make('played_count')
                    ->label('Played')
                    ->sortable(),
                TextColumn::make('last_played_at')
                    ->label('Last')
                    ->date('j M Y')
                    ->placeholder('—')
                    ->sortable()
                    ->visibleFrom('md'),
                TextColumn::make('parts')
                    ->label('Usual parts')
                    ->state(fn (Song $record): string => $record->usualParts->where('is_active', true)->pluck('name')->join(', '))
                    ->placeholder('Default parts')
                    ->visibleFrom('lg'),
                TextColumn::make('source')
                    ->label('From')
                    ->formatStateUsing(fn (?string $state): string => match ($state) {
                        'deezer' => 'Deezer',
                        null => 'Typed',
                        default => ucfirst($state),
                    })
                    ->placeholder('Typed')
                    ->visibleFrom('lg'),
            ])
            ->recordActions([
                ActionGroup::make([
                    EditAction::make()
                        ->before(fn (EditAction $action, Song $record, array $data) => SavedSince::check($action, $record, $data, 'song'))
                        ->fillForm(fn (Song $record): array => [
                            ...$record->only(['title', 'artist', 'is_standard', 'year']),
                            'genres' => $record->genres->pluck('name')->all(),
                            'usual_parts' => $record->usualParts->pluck('id')->all(),
                        ])
                        ->using(fn (Song $record, array $data, EditAction $action, UpdateSong $songs, MarkStandard $standards): Song => Refusal::show($action, function () use ($record, $data, $songs, $standards): Song {
                            $songs->handle(auth()->user(), $record, ['title' => $data['title'], 'artist' => $data['artist']]);
                            $standards->handle(auth()->user(), $record, (bool) $data['is_standard']);
                            $songs->details(auth()->user(), $record, filled($data['year'] ?? null) ? (int) $data['year'] : null, array_values($data['genres'] ?? []));

                            return $songs->usualParts(auth()->user(), $record, array_map('intval', array_values($data['usual_parts'] ?? [])));
                        })),
                    Action::make('lookUpDetails')
                        ->label('Look up genre and year')
                        ->icon('heroicon-o-arrow-path')
                        ->requiresConfirmation()
                        ->modalHeading(fn (Song $record): string => "Look up “{$record->title}” on Deezer")
                        ->modalDescription('Deezer’s year and genres replace the ones here, even ones set by hand. Anything Deezer doesn’t know stays as it is.')
                        ->modalSubmitActionLabel('Look up')
                        ->action(function (Song $record, LookUpSongDetails $lookUp): void {
                            $details = $lookUp->now(auth()->user(), $record);

                            if ($details === null) {
                                Notification::make()->title('Couldn’t reach Deezer. Try again in a minute.')->danger()->send();
                            } elseif ($details['year'] === null && $details['genres'] === []) {
                                Notification::make()->title("Deezer doesn’t know “{$record->title}”, so nothing changed")->warning()->send();
                            } else {
                                Notification::make()
                                    ->title("“{$record->title}”: ".implode(' · ', array_filter([implode(', ', $details['genres']), $details['year']])))
                                    ->success()
                                    ->send();
                            }
                        }),
                    Action::make('toggleStandard')
                        ->label(fn (Song $record): string => $record->is_standard ? 'Not a standard' : 'Mark as a standard')
                        ->icon('heroicon-o-star')
                        ->action(fn (Song $record): Song => app(MarkStandard::class)->handle(auth()->user(), $record, ! $record->is_standard)),
                    Action::make('mergeInto')
                        ->label('Same song as…')
                        ->icon('heroicon-o-arrows-pointing-in')
                        ->modalDescription(fn (Song $record): string => "Every set with “{$record->title}” and every “I can play this” moves to the song you pick, and “{$record->title}” goes from the songbook.")
                        ->schema([
                            Select::make('kept_song_id')
                                ->label('Keep')
                                ->required()
                                ->searchable()
                                ->getSearchResultsUsing(fn (string $search, Song $record): array => Song::query()
                                    ->whereKeyNot($record->id)
                                    ->where(fn (Builder $query) => $query->where('title', 'like', "%{$search}%")->orWhere('artist', 'like', "%{$search}%"))
                                    ->orderByDesc('is_standard')
                                    ->orderBy('title')
                                    ->limit(20)
                                    ->get()
                                    ->mapWithKeys(fn (Song $song): array => [$song->id => "{$song->title} — {$song->artist}"])
                                    ->all())
                                ->getOptionLabelUsing(fn (mixed $value): ?string => ($song = Song::query()->find($value)) ? "{$song->title} — {$song->artist}" : null),
                        ])
                        ->modalSubmitActionLabel('Merge')
                        ->action(function (Song $record, array $data): void {
                            $kept = Song::query()->findOrFail($data['kept_song_id']);
                            app(MergeSongs::class)->handle($kept, collect([$record]));
                            Notification::make()->title("Merged into {$kept->title}")->success()->send();
                        }),
                    Action::make('delete')
                        ->label('Delete')
                        ->icon('heroicon-o-trash')
                        ->color('danger')
                        ->requiresConfirmation()
                        ->modalHeading(fn (Song $record): string => "Delete “{$record->title}”")
                        ->modalDescription('Only for a song that has never been on a set. Who can play it and its usual parts go too, and there is no Bring back.')
                        ->action(function (Action $action, Song $record, DeleteSong $songs): void {
                            Refusal::show($action, fn () => $songs->handle(auth()->user(), $record));
                            Notification::make()->title("Deleted “{$record->title}”")->success()->send();
                        }),
                ]),
            ])
            ->toolbarActions([
                BulkActionGroup::make([
                    BulkAction::make('merge')
                        ->label('Merge into one')
                        ->icon('heroicon-o-arrows-pointing-in')
                        ->modalHeading(fn (Collection $records): string => 'Merge '.$records->count().' songs')
                        ->modalDescription('Every set and "I can play this" moves to the song you keep. The others go from the songbook.')
                        ->schema(fn (Collection $records): array => [
                            Select::make('kept_song_id')
                                ->label('Keep')
                                ->required()
                                ->options($records->mapWithKeys(fn (Song $song): array => [$song->id => "{$song->title} — {$song->artist}"])->all()),
                        ])
                        ->modalSubmitActionLabel('Merge')
                        ->deselectRecordsAfterCompletion()
                        ->action(function (Collection $records, array $data): void {
                            $kept = $records->firstWhere('id', (int) $data['kept_song_id']);
                            app(MergeSongs::class)->handle($kept, $records);
                            Notification::make()->title("Merged into {$kept->title}")->success()->send();
                        }),
                    BulkAction::make('markStandard')
                        ->label('Mark as standards')
                        ->icon('heroicon-o-star')
                        ->deselectRecordsAfterCompletion()
                        ->action(fn (Collection $records) => $records->each(fn (Song $song): Song => app(MarkStandard::class)->handle(auth()->user(), $song, true))),
                    BulkAction::make('notStandard')
                        ->label('Not standards')
                        ->icon('heroicon-o-minus-circle')
                        ->deselectRecordsAfterCompletion()
                        ->action(fn (Collection $records) => $records->each(fn (Song $song): Song => app(MarkStandard::class)->handle(auth()->user(), $song, false))),
                ]),
            ]);
    }

    /**
     * Songs that share a title and artist once tidied (case, "(Live)", "Remastered" and so on).
     *
     * @param  Builder<Song>  $query
     * @return Builder<Song>
     */
    public static function possibleDuplicates(Builder $query): Builder
    {
        return $query->whereExists(fn ($twin) => $twin
            ->from('songs as twins')
            ->whereColumn('twins.normalised_title', 'songs.normalised_title')
            ->whereColumn('twins.normalised_artist', 'songs.normalised_artist')
            ->whereColumn('twins.id', '!=', 'songs.id'));
    }

    public static function getPages(): array
    {
        return [
            'index' => ManageSongs::route('/'),
        ];
    }
}
