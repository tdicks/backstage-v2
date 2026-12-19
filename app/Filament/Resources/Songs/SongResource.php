<?php

namespace App\Filament\Resources\Songs;

use App\Actions\Songbook\MarkStandard;
use App\Actions\Songbook\MergeSongs;
use App\Enums\JamStatus;
use App\Filament\Resources\Songs\Pages\ManageSongs;
use App\Models\Part;
use App\Models\Song;
use BackedEnum;
use Filament\Actions\Action;
use Filament\Actions\ActionGroup;
use Filament\Actions\BulkAction;
use Filament\Actions\BulkActionGroup;
use Filament\Actions\EditAction;
use Filament\Forms\Components\Select;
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
                TextInput::make('title')->required()->maxLength(200),
                TextInput::make('artist')->required()->maxLength(200),
                Toggle::make('is_standard')->label('Standard'),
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
            ->modifyQueryUsing(fn (Builder $query): Builder => self::withPlays($query)->with(['usualParts']))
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
                TextColumn::make('last_played_on')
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
                        ->fillForm(fn (Song $record): array => [
                            ...$record->only(['title', 'artist', 'is_standard']),
                            'usual_parts' => $record->usualParts->pluck('id')->all(),
                        ])
                        ->using(function (Song $record, array $data): Song {
                            $record->update(['title' => $data['title'], 'artist' => $data['artist']]);
                            app(MarkStandard::class)->handle(auth()->user(), $record, (bool) $data['is_standard']);
                            $record->usualParts()->sync(collect($data['usual_parts'] ?? [])
                                ->values()
                                ->mapWithKeys(fn (mixed $id, int $index): array => [(int) $id => ['position' => $index + 1]])
                                ->all());

                            return $record;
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
     * How often each song has been played (on a set that was played, or at a jam that's over) and
     * the last jam it was played at.
     *
     * @param  Builder<Song>  $query
     * @return Builder<Song>
     */
    public static function withPlays(Builder $query): Builder
    {
        $played = fn ($setSongs) => $setSongs
            ->join('sets', 'sets.id', '=', 'set_songs.set_id')
            ->leftJoin('jams', 'jams.id', '=', 'sets.jam_id')
            ->whereColumn('set_songs.song_id', 'songs.id')
            ->whereNull('set_songs.deleted_at')
            ->whereNull('sets.deleted_at')
            ->where(fn ($set) => $set->whereNotNull('sets.played_at')->orWhere('jams.status', JamStatus::Finished->value));

        return $query
            ->select('songs.*')
            ->selectSub(fn ($sub) => $played($sub->from('set_songs')->selectRaw('count(*)')), 'played_count')
            ->selectSub(fn ($sub) => $played($sub->from('set_songs')->selectRaw('max(jams.starts_on)')), 'last_played_on');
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
