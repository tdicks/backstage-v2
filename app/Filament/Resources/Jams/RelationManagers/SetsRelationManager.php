<?php

namespace App\Filament\Resources\Jams\RelationManagers;

use App\Actions\Sets\AddSong;
use App\Actions\Sets\RubOutSet;
use App\Actions\Sets\StartSet;
use App\Actions\Sets\UpdateSet;
use App\Filament\Resources\Jams\Schemas\SheetPickers;
use App\Models\Jam;
use App\Models\Person;
use App\Models\Set;
use App\Models\Song;
use Filament\Actions\Action;
use Filament\Actions\ActionGroup;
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
            ->defaultSort('position')
            ->columns([
                TextColumn::make('name')
                    ->weight('semibold')
                    ->description(fn (Set $record): string => 'Run by '.$record->owner->displayName()),
                TextColumn::make('state')
                    ->label('')
                    ->badge()
                    ->state(fn (Set $record): ?string => match (true) {
                        $record->trashed() => 'Rubbed out',
                        $record->played_at !== null => 'Played',
                        $record->skipped_at !== null => 'Skipped',
                        ! $record->is_taking_names => 'Sign-ups closed',
                        default => null,
                    })
                    ->color(fn (?string $state): string => $state === 'Rubbed out' ? 'danger' : 'gray'),
                TextColumn::make('set_songs_count')->label('Songs')->visibleFrom('md'),
                TextColumn::make('deleted_at')->label('Rubbed out')->dateTime('j M H:i')->placeholder('—')->visibleFrom('md'),
            ])
            ->filters([TrashedFilter::make()->label('Rubbed out')])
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
                    Action::make('edit')
                        ->label('Edit')
                        ->icon('heroicon-o-pencil-square')
                        ->visible(fn (Set $record): bool => ! $record->trashed())
                        ->fillForm(fn (Set $record): array => $record->only(['name', 'owner_person_id', 'is_taking_names']))
                        ->schema([
                            TextInput::make('name')->required()->maxLength(60),
                            SheetPickers::member('owner_person_id', 'Run by')->required(),
                            Toggle::make('is_taking_names')->label('Taking names'),
                        ])
                        ->action(function (Set $record, array $data): void {
                            app(UpdateSet::class)->handle(auth()->user(), $record, $record->version, [
                                'name' => trim($data['name']),
                                'owner_person_id' => (int) $data['owner_person_id'],
                                'is_taking_names' => (bool) $data['is_taking_names'],
                            ], correcting: true);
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
                        ->label('Rub out')
                        ->icon('heroicon-o-trash')
                        ->color('danger')
                        ->requiresConfirmation()
                        ->modalDescription('Its songs and names go with it. Bring back puts everything back.')
                        ->visible(fn (Set $record): bool => ! $record->trashed())
                        ->action(function (Set $record): void {
                            app(RubOutSet::class)->handle(auth()->user(), $record, correcting: true);
                            Notification::make()->title("Rubbed out {$record->name}")->success()->send();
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

    private function jam(): Jam
    {
        /** @var Jam $jam */
        $jam = $this->getOwnerRecord();

        return $jam;
    }
}
