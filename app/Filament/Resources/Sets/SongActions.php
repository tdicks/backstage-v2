<?php

namespace App\Filament\Resources\Sets;

use App\Actions\Sets\MoveSong;
use App\Actions\Sets\MoveSongToSet;
use App\Actions\Sets\Parts;
use App\Actions\Sets\RubOutSong;
use App\Actions\Sets\TickOffSong;
use App\Actions\Sets\WriteSongNote;
use App\Actions\Sheet\ChooseWhoPlays;
use App\Filament\Resources\Jams\Schemas\SheetPickers;
use App\Filament\Resources\Refusal;
use App\Models\Part;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use Filament\Actions\Action;
use Filament\Actions\ActionGroup;
use Filament\Forms\Components\Select;
use Filament\Forms\Components\TextInput;
use Filament\Notifications\Notification;
use Filament\Schemas\Components\Utilities\Get;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Validation\ValidationException;

/**
 * The back office's menu on a song in a set, on a jam's Songs tab and on a set's page: who plays,
 * parts, its place in the set, its note, ticking it off, and Delete / Bring back. All go through
 * the app's actions as corrections.
 */
class SongActions
{
    public static function menu(): ActionGroup
    {
        return ActionGroup::make([
            self::whoPlays(),
            self::addPart(),
            self::takePartOff(),
            self::move('up'),
            self::move('down'),
            self::moveToSet(),
            self::note(),
            self::tickOff(true),
            self::tickOff(false),
            self::rubOut(),
            self::bringBack(),
        ]);
    }

    private static function whoPlays(): Action
    {
        return Action::make('whoPlays')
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
            ->action(fn (SetSong $record, array $data) => self::saveWhoPlays($record, $data));
    }

    private static function addPart(): Action
    {
        return Action::make('addPart')
            ->label('Add a part')
            ->icon('heroicon-o-plus')
            ->visible(fn (SetSong $record): bool => ! $record->trashed())
            ->schema([SheetPickers::part()])
            ->action(function (SetSong $record, array $data, Parts $parts): void {
                $part = Part::query()->findOrFail($data['part_id']);
                $parts->add(auth()->user(), $record, $part, correcting: true);
                Notification::make()->title("Added {$part->name} to {$record->song->title}")->success()->send();
            });
    }

    private static function takePartOff(): Action
    {
        return Action::make('takePartOff')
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
            ->action(function (SetSong $record, array $data, Parts $parts): void {
                $slot = $record->slots->firstWhere('id', (int) $data['slot_id']);

                if ($slot !== null) {
                    $parts->rubOut(auth()->user(), $slot, correcting: true);
                    Notification::make()->title("Took {$slot->part->name} off {$record->song->title}")->success()->send();
                }
            });
    }

    /** One place up or down its set. Whoever runs the set is told. */
    private static function move(string $direction): Action
    {
        return Action::make($direction === 'up' ? 'moveUp' : 'moveDown')
            ->label($direction === 'up' ? 'Move up' : 'Move down')
            ->icon($direction === 'up' ? 'heroicon-o-arrow-up' : 'heroicon-o-arrow-down')
            ->visible(fn (SetSong $record): bool => ! $record->trashed())
            ->action(function (Action $action, SetSong $record, MoveSong $moves) use ($direction): void {
                Refusal::show($action, fn () => $moves->handle(auth()->user(), $record, $direction, correcting: true));
                Notification::make()->title("Moved {$record->song->title} {$direction}")->success()->send();
            });
    }

    /** To the end of another set, with its parts, the names on them and its note. */
    private static function moveToSet(): Action
    {
        return Action::make('moveToSet')
            ->label('Move to another set')
            ->icon('heroicon-o-arrows-right-left')
            ->visible(fn (SetSong $record): bool => ! $record->trashed())
            ->modalHeading(fn (SetSong $record): string => "Move {$record->song->title} to another set")
            ->modalDescription('The song goes to the end of that set, with its parts, the names on them and its note. Whoever runs either set is told.')
            ->schema(fn (SetSong $record): array => [
                Select::make('set_id')
                    ->label('Set')
                    ->required()
                    ->searchable()
                    ->getSearchResultsUsing(fn (string $search): array => self::sets()
                        ->whereKeyNot($record->set_id)
                        ->where('sets.name', 'like', "%{$search}%")
                        ->limit(20)
                        ->get()
                        ->mapWithKeys(fn (Set $set): array => [$set->id => self::setLabel($set)])
                        ->all())
                    ->getOptionLabelUsing(fn (mixed $value): ?string => ($set = Set::query()->with('jam')->find($value)) ? self::setLabel($set) : null)
                    ->helperText('Type part of the set’s name. Planned sets and sets on other jams are included.'),
            ])
            ->modalSubmitActionLabel('Move')
            ->action(function (Action $action, SetSong $record, array $data, MoveSongToSet $moves): void {
                $to = Set::query()->findOrFail($data['set_id']);
                Refusal::show($action, fn () => $moves->handle(auth()->user(), $record, $to));
                Notification::make()->title("Moved {$record->song->title} to {$to->name}")->success()->send();
            });
    }

    /** @return Builder<Set> */
    private static function sets(): Builder
    {
        return Set::query()->with('jam')->orderByDesc('updated_at');
    }

    private static function setLabel(Set $set): string
    {
        return $set->name.' · '.($set->jam === null ? 'planned' : "{$set->jam->name}, {$set->jam->starts_on->format('j M Y')}");
    }

    /** A short note on the song in this set ("Capo 2", "Slow intro"). Empty rubs it out. */
    private static function note(): Action
    {
        return Action::make('note')
            ->label(fn (SetSong $record): string => $record->notes === null ? 'Write a note' : 'Change the note')
            ->icon('heroicon-o-chat-bubble-bottom-center-text')
            ->visible(fn (SetSong $record): bool => ! $record->trashed())
            ->fillForm(fn (SetSong $record): array => ['note' => $record->notes])
            ->schema([TextInput::make('note')->label('Note')->maxLength(120)->helperText('Leave empty to rub the note out.')])
            ->modalSubmitActionLabel('Save')
            ->action(function (Action $action, SetSong $record, array $data, WriteSongNote $notes): void {
                Refusal::show($action, fn () => $notes->handle(auth()->user(), $record, $data['note'] ?? null, correcting: true));
                Notification::make()->title('Saved')->success()->send();
            });
    }

    /** Ticks a song off as played, or takes the tick away. Only on a set that's on a jam. */
    private static function tickOff(bool $played): Action
    {
        return Action::make($played ? 'markPlayed' : 'markNotPlayed')
            ->label($played ? 'Played' : 'Not played')
            ->icon($played ? 'heroicon-o-check-circle' : 'heroicon-o-x-circle')
            ->visible(fn (SetSong $record): bool => ! $record->trashed() && $record->set?->jam_id !== null && ($record->played_at === null) === $played)
            ->action(function (Action $action, SetSong $record, TickOffSong $ticks) use ($played): void {
                Refusal::show($action, fn () => $ticks->handle(auth()->user(), $record, $played, correcting: true));
                Notification::make()->title($played ? "Ticked off {$record->song->title}" : "{$record->song->title} isn’t played")->success()->send();
            });
    }

    private static function rubOut(): Action
    {
        return Action::make('rubOut')
            ->label('Delete')
            ->icon('heroicon-o-trash')
            ->color('danger')
            ->requiresConfirmation()
            ->modalDescription('The song\'s parts and names go too. Bring back puts everything back.')
            ->visible(fn (SetSong $record): bool => ! $record->trashed())
            ->action(function (SetSong $record, RubOutSong $songs): void {
                $songs->handle(auth()->user(), $record, correcting: true);
                Notification::make()->title("Deleted {$record->song->title}")->success()->send();
            });
    }

    private static function bringBack(): Action
    {
        return Action::make('bringBack')
            ->label('Bring back')
            ->icon('heroicon-o-arrow-path')
            ->visible(fn (SetSong $record): bool => $record->trashed())
            ->action(function (SetSong $record, RubOutSong $songs): void {
                $songs->undo(auth()->user(), $record);
                Notification::make()->title("{$record->song->title} is back on {$record->set->name}")->success()->send();
            });
    }

    /**
     * Saves "Who plays": names taken off first, then names put on, so someone can move between
     * parts in one save.
     *
     * @param  array<string, mixed>  $data
     */
    private static function saveWhoPlays(SetSong $setSong, array $data): void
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
}
