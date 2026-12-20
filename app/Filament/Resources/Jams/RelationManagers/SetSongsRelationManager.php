<?php

namespace App\Filament\Resources\Jams\RelationManagers;

use App\Actions\Sets\AddSong;
use App\Actions\Sets\Parts;
use App\Actions\Sets\RubOutSong;
use App\Actions\Sheet\ChooseWhoPlays;
use App\Filament\Resources\Jams\Schemas\SheetPickers;
use App\Models\Jam;
use App\Models\Part;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\Song;
use Filament\Actions\Action;
use Filament\Actions\ActionGroup;
use Filament\Forms\Components\Select;
use Filament\Notifications\Notification;
use Filament\Resources\RelationManagers\RelationManager;
use Filament\Schemas\Components\Utilities\Get;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Filters\SelectFilter;
use Filament\Tables\Filters\TrashedFilter;
use Filament\Tables\Table;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Validation\ValidationException;

/**
 * Every song on the jam's sets: add songs, choose who plays each part, add and take off parts,
 * and rub songs out, at any time. Part rules are a note here, not a block: an admin can keep
 * someone on clashing parts. Rubbed-out songs can be brought back.
 */
class SetSongsRelationManager extends RelationManager
{
    protected static string $relationship = 'setSongs';

    protected static ?string $title = 'Songs';

    public function table(Table $table): Table
    {
        return $table
            ->modifyQueryUsing(fn (Builder $query): Builder => $query->with(['song', 'set', 'slots.part', 'slots.person']))
            ->defaultSort(fn (Builder $query): Builder => $query->orderBy('sets.position')->orderBy('set_songs.position'))
            ->columns([
                TextColumn::make('song.title')
                    ->label('Song')
                    ->weight('semibold')
                    ->description(fn (SetSong $record): string => $record->song->artist),
                TextColumn::make('set.name')->label('Set'),
                TextColumn::make('who_plays')
                    ->label('Who plays')
                    ->state(fn (SetSong $record): string => $record->slots
                        ->map(fn (Slot $slot): string => $slot->part->name.': '.($slot->person?->displayName() ?? 'free'))
                        ->join(' · ') ?: 'No parts')
                    ->wrap()
                    ->visibleFrom('lg'),
                TextColumn::make('state')
                    ->label('')
                    ->badge()
                    ->state(fn (SetSong $record): ?string => match (true) {
                        $record->trashed() => 'Rubbed out',
                        $record->played_at !== null => 'Played',
                        $record->skipped_at !== null => 'Skipped',
                        default => null,
                    })
                    ->color(fn (?string $state): string => $state === 'Rubbed out' ? 'danger' : 'gray'),
            ])
            ->filters([
                SelectFilter::make('set_id')->label('Set')->options(fn (): array => $this->jam()->sets()->orderBy('position')->pluck('name', 'id')->all()),
                TrashedFilter::make()->label('Rubbed out'),
            ])
            ->headerActions([
                Action::make('addSong')
                    ->label('Add a song')
                    ->schema([
                        Select::make('set_id')
                            ->label('Set')
                            ->required()
                            ->options(fn (): array => $this->jam()->sets()->orderBy('position')->pluck('name', 'id')->all()),
                        SheetPickers::song(),
                    ])
                    ->action(function (array $data): void {
                        $set = Set::query()->findOrFail($data['set_id']);
                        $song = Song::query()->findOrFail($data['song_id']);
                        app(AddSong::class)->handle(auth()->user(), $set, $song, correcting: true);
                        Notification::make()->title("Added {$song->title} to {$set->name}")->success()->send();
                    }),
            ])
            ->recordActions([
                ActionGroup::make([
                    Action::make('whoPlays')
                        ->label('Who plays')
                        ->icon('heroicon-o-user-group')
                        ->visible(fn (SetSong $record): bool => ! $record->trashed() && $record->slots->isNotEmpty())
                        ->modalHeading(fn (SetSong $record): string => "Who plays {$record->song->title}")
                        ->modalSubmitActionLabel('Save')
                        ->fillForm(fn (SetSong $record): array => $record->slots->mapWithKeys(fn (Slot $slot): array => ["slot_{$slot->id}" => $slot->person_id])->all())
                        ->schema(fn (SetSong $record): array => $record->slots
                            ->map(fn (Slot $slot) => SheetPickers::player("slot_{$slot->id}", $slot->part->name)
                                ->live()
                                ->helperText(fn (Get $get): ?string => SheetPickers::clashNote($slot, $record->slots, $get)))
                            ->all())
                        ->action(fn (SetSong $record, array $data) => $this->saveWhoPlays($record, $data)),
                    Action::make('addPart')
                        ->label('Add a part')
                        ->icon('heroicon-o-plus')
                        ->visible(fn (SetSong $record): bool => ! $record->trashed())
                        ->schema([SheetPickers::part()])
                        ->action(function (SetSong $record, array $data): void {
                            $part = Part::query()->findOrFail($data['part_id']);
                            app(Parts::class)->add(auth()->user(), $record, $part, correcting: true);
                            Notification::make()->title("Added {$part->name} to {$record->song->title}")->success()->send();
                        }),
                    Action::make('takePartOff')
                        ->label('Take a part off')
                        ->icon('heroicon-o-minus')
                        ->color('danger')
                        ->visible(fn (SetSong $record): bool => ! $record->trashed() && $record->slots->isNotEmpty())
                        ->schema(fn (SetSong $record): array => [
                            Select::make('slot_id')
                                ->label('Part')
                                ->required()
                                ->options($record->slots->mapWithKeys(fn (Slot $slot): array => [
                                    $slot->id => $slot->part->name.($slot->person ? " ({$slot->person->displayName()})" : ''),
                                ])->all()),
                        ])
                        ->action(function (SetSong $record, array $data): void {
                            $slot = $record->slots->firstWhere('id', (int) $data['slot_id']);

                            if ($slot !== null) {
                                app(Parts::class)->rubOut(auth()->user(), $slot, correcting: true);
                                Notification::make()->title("Took {$slot->part->name} off {$record->song->title}")->success()->send();
                            }
                        }),
                    Action::make('rubOut')
                        ->label('Rub out')
                        ->icon('heroicon-o-trash')
                        ->color('danger')
                        ->requiresConfirmation()
                        ->modalDescription('Its parts and names go with it. Bring back puts everything back.')
                        ->visible(fn (SetSong $record): bool => ! $record->trashed())
                        ->action(function (SetSong $record): void {
                            app(RubOutSong::class)->handle(auth()->user(), $record, correcting: true);
                            Notification::make()->title("Rubbed out {$record->song->title}")->success()->send();
                        }),
                    Action::make('bringBack')
                        ->label('Bring back')
                        ->icon('heroicon-o-arrow-path')
                        ->visible(fn (SetSong $record): bool => $record->trashed())
                        ->action(function (SetSong $record): void {
                            app(RubOutSong::class)->undo(auth()->user(), $record);
                            Notification::make()->title("{$record->song->title} is back on {$record->set->name}")->success()->send();
                        }),
                ]),
            ]);
    }

    /**
     * Saves "Who plays": names taken off first, then names put on, so someone can move between
     * parts in one save.
     *
     * @param  array<string, mixed>  $data
     */
    private function saveWhoPlays(SetSong $setSong, array $data): void
    {
        $chosen = $setSong->slots->mapWithKeys(fn (Slot $slot): array => [$slot->id => filled($data["slot_{$slot->id}"] ?? null) ? (int) $data["slot_{$slot->id}"] : null]);
        $changed = $setSong->slots->filter(fn (Slot $slot): bool => $chosen[$slot->id] !== $slot->person_id);
        $whoPlays = app(ChooseWhoPlays::class);

        try {
            $changed->filter(fn (Slot $slot): bool => $chosen[$slot->id] === null)
                ->each(fn (Slot $slot) => $whoPlays->correct(auth()->user(), $slot, null));
            $changed->filter(fn (Slot $slot): bool => $chosen[$slot->id] !== null)
                ->each(fn (Slot $slot) => $whoPlays->correct(auth()->user(), $slot->fresh() ?? $slot, Person::query()->findOrFail($chosen[$slot->id])));
        } catch (ValidationException $exception) {
            Notification::make()->title("Couldn't save all of that")->body(collect($exception->errors())->flatten()->first())->danger()->send();

            return;
        }

        Notification::make()->title($changed->isEmpty() ? 'Nothing changed' : 'Saved')->success()->send();
    }

    private function jam(): Jam
    {
        /** @var Jam $jam */
        $jam = $this->getOwnerRecord();

        return $jam;
    }
}
