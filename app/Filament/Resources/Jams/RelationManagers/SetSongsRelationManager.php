<?php

namespace App\Filament\Resources\Jams\RelationManagers;

use App\Actions\Sets\AddSong;
use App\Filament\Resources\Jams\Schemas\SheetPickers;
use App\Filament\Resources\Sets\SongActions;
use App\Models\Jam;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\Song;
use Filament\Actions\Action;
use Filament\Forms\Components\Select;
use Filament\Notifications\Notification;
use Filament\Resources\RelationManagers\RelationManager;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Filters\SelectFilter;
use Filament\Tables\Filters\TrashedFilter;
use Filament\Tables\Table;
use Illuminate\Database\Eloquent\Builder;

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
                    ->description(fn (SetSong $record): string => collect([$record->song->artist, $record->notes])->filter()->join(' · ')),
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
                        $record->trashed() => 'Deleted',
                        $record->played_at !== null => 'Played',
                        $record->skipped_at !== null => 'Skipped',
                        default => null,
                    })
                    ->color(fn (?string $state): string => $state === 'Deleted' ? 'danger' : 'gray'),
            ])
            ->filters([
                SelectFilter::make('set_id')->label('Set')->options(fn (): array => $this->jam()->sets()->orderBy('position')->pluck('name', 'id')->all()),
                TrashedFilter::make()->label('Deleted'),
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
            ->recordActions([SongActions::menu()]);
    }

    private function jam(): Jam
    {
        /** @var Jam $jam */
        $jam = $this->getOwnerRecord();

        return $jam;
    }
}
