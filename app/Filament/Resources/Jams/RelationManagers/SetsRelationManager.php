<?php

namespace App\Filament\Resources\Jams\RelationManagers;

use App\Actions\Jams\RunTheNight;
use App\Actions\Sets\AddSong;
use App\Actions\Sets\RubOutSet;
use App\Actions\Sets\StartSet;
use App\Actions\Sets\UpdateSet;
use App\Exceptions\StaleVersion;
use App\Filament\Resources\Jams\Schemas\SheetPickers;
use App\Filament\Resources\Refusal;
use App\Filament\Resources\SavedSince;
use App\Models\Jam;
use App\Models\Person;
use App\Models\Set;
use App\Models\Song;
use App\Support\RunningOrder;
use Filament\Actions\Action;
use Filament\Actions\ActionGroup;
use Filament\Forms\Components\Hidden;
use Filament\Forms\Components\TextInput;
use Filament\Forms\Components\Toggle;
use Filament\Notifications\Notification;
use Filament\Resources\RelationManagers\RelationManager;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Filters\TrashedFilter;
use Filament\Tables\Table;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\SoftDeletingScope;

/**
 * The jam's sets: start one for someone, rename it, change who runs it, open or close its
 * sign-ups, add songs and rub it out, at any time. Rubbed-out sets can be brought back long after
 * Undo has gone. Everything goes through the sheet's actions as a back-office correction.
 */
class SetsRelationManager extends RelationManager
{
    protected static string $relationship = 'sets';

    public function table(Table $table): Table
    {
        return $table
            ->modifyQueryUsing(fn (Builder $query): Builder => $query
                ->withoutGlobalScopes([SoftDeletingScope::class])
                ->with('owner')
                ->withCount('setSongs'))
            ->defaultSort(fn (Builder $query): Builder => $query->orderByRaw('running_order is null')->orderBy('running_order')->orderBy('position')->orderBy('id'))
            ->columns([
                TextColumn::make('name')
                    ->weight('semibold')
                    ->description(fn (Set $record): string => 'Run by '.$record->owner->displayName()),
                TextColumn::make('state')
                    ->label('')
                    ->badge()
                    ->state(fn (Set $record): ?string => match (true) {
                        $record->trashed() => 'Deleted',
                        $record->is_featured => 'Featured',
                        $record->played_at !== null => 'Played',
                        $record->skipped_at !== null => 'Skipped',
                        ! $record->is_taking_names => 'Sign-ups closed',
                        default => null,
                    })
                    ->color(fn (?string $state): string => match ($state) {
                        'Deleted' => 'danger',
                        'Featured' => 'warning',
                        default => 'gray',
                    }),
                TextColumn::make('set_songs_count')->label('Songs')->visibleFrom('md'),
                TextColumn::make('deleted_at')->label('Deleted')->dateTime('j M H:i')->placeholder('—')->visibleFrom('md'),
            ])
            ->filters([TrashedFilter::make()->label('Deleted')])
            ->headerActions([
                Action::make('newSet')
                    ->label('New set')
                    ->schema([
                        SheetPickers::member('owner_person_id', 'Run by')->required(),
                        TextInput::make('name')->maxLength(60)->placeholder("Their name's set"),
                    ])
                    ->action(function (array $data): void {
                        $owner = Person::query()->findOrFail($data['owner_person_id']);
                        $set = app(StartSet::class)->handle(auth()->user(), $this->jam(), $owner, filled($data['name'] ?? null) ? trim($data['name']) : null);
                        Notification::make()->title("Started {$set->name}")->success()->send();
                    }),
            ])
            ->recordActions([
                ActionGroup::make([
                    $this->moveInRunningOrder(-1),
                    $this->moveInRunningOrder(1),
                    Action::make('edit')
                        ->label('Edit')
                        ->icon('heroicon-o-pencil-square')
                        ->visible(fn (Set $record): bool => ! $record->trashed())
                        ->fillForm(fn (Set $record): array => $record->only(['name', 'owner_person_id', 'is_taking_names', 'is_featured', 'version']))
                        ->schema([
                            Hidden::make('version'),
                            TextInput::make('name')->required()->maxLength(60),
                            SheetPickers::member('owner_person_id', 'Run by')->required(),
                            Toggle::make('is_taking_names')->label('Taking names'),
                            Toggle::make('is_featured')->label('Featured')->helperText('Shows first in the list of sets, with a gold edge. The running order stays the same.'),
                        ])
                        ->action(function (Action $action, Set $record, array $data): void {
                            try {
                                app(UpdateSet::class)->handle(auth()->user(), $record, (int) ($data['version'] ?? $record->version), [
                                    'name' => trim($data['name']),
                                    'owner_person_id' => (int) $data['owner_person_id'],
                                    'is_taking_names' => (bool) $data['is_taking_names'],
                                    'is_featured' => (bool) $data['is_featured'],
                                ], correcting: true);
                            } catch (StaleVersion) {
                                SavedSince::refuse('set');
                                $action->halt();
                            }

                            Notification::make()->title('Saved')->success()->send();
                        }),
                    Action::make('addSong')
                        ->label('Add a song')
                        ->icon('heroicon-o-musical-note')
                        ->visible(fn (Set $record): bool => ! $record->trashed())
                        ->schema([SheetPickers::song()])
                        ->action(function (Set $record, array $data): void {
                            $song = Song::query()->findOrFail($data['song_id']);
                            app(AddSong::class)->handle(auth()->user(), $record, $song, correcting: true);
                            Notification::make()->title("Added {$song->title} to {$record->name}")->success()->send();
                        }),
                    Action::make('rubOut')
                        ->label('Delete')
                        ->icon('heroicon-o-trash')
                        ->color('danger')
                        ->requiresConfirmation()
                        ->modalDescription('The set\'s songs and names go too. Bring back puts everything back.')
                        ->visible(fn (Set $record): bool => ! $record->trashed())
                        ->action(function (Set $record): void {
                            app(RubOutSet::class)->handle(auth()->user(), $record, correcting: true);
                            Notification::make()->title("Deleted {$record->name}")->success()->send();
                        }),
                    Action::make('bringBack')
                        ->label('Bring back')
                        ->icon('heroicon-o-arrow-path')
                        ->visible(fn (Set $record): bool => $record->trashed())
                        ->action(function (Set $record): void {
                            app(RubOutSet::class)->undo(auth()->user(), $record);
                            Notification::make()->title("{$record->name} is back")->success()->send();
                        }),
                ]),
            ]);
    }

    /** One place earlier (-1) or later (1) in the running order, through the app's action. */
    private function moveInRunningOrder(int $step): Action
    {
        return Action::make($step < 0 ? 'moveEarlier' : 'moveLater')
            ->label($step < 0 ? 'Move earlier' : 'Move later')
            ->icon($step < 0 ? 'heroicon-o-arrow-up' : 'heroicon-o-arrow-down')
            ->visible(function (Set $record) use ($step): bool {
                if ($record->trashed()) {
                    return false;
                }

                $order = RunningOrder::sets($this->jam()->load('sets'))->pluck('id');
                $at = $order->search($record->id);

                return $at !== false && $order->has($at + $step);
            })
            ->action(function (Action $action, Set $record, RunTheNight $night) use ($step): void {
                $order = RunningOrder::sets($this->jam()->load('sets'))->pluck('id')->all();
                $at = array_search($record->id, $order, true);

                if ($at === false || ! isset($order[$at + $step])) {
                    return;
                }

                [$order[$at], $order[$at + $step]] = [$order[$at + $step], $order[$at]];
                Refusal::show($action, fn () => $night->arrange(auth()->user(), $this->jam(), $order, correcting: true));
                Notification::make()->title("Moved {$record->name} ".($step < 0 ? 'earlier' : 'later'))->success()->send();
            });
    }

    private function jam(): Jam
    {
        /** @var Jam $jam */
        $jam = $this->getOwnerRecord();

        return $jam;
    }
}
