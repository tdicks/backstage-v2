<?php

namespace App\Filament\Resources\Sets\RelationManagers;

use App\Actions\Sets\AddSong;
use App\Filament\Resources\Jams\Schemas\SheetPickers;
use App\Filament\Resources\Sets\SongActions;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\Song;
use Filament\Actions\Action;
use Filament\Notifications\Notification;
use Filament\Resources\RelationManagers\RelationManager;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Filters\TrashedFilter;
use Filament\Tables\Table;
use Illuminate\Database\Eloquent\Builder;

/** A set's songs in order, with the same menu as a jam's Songs tab. Planned sets' songs are only here. */
class SongsRelationManager extends RelationManager
{
    protected static string $relationship = 'setSongs';

    protected static ?string $title = 'Songs';

    public function table(Table $table): Table
    {
        return $table
            ->modifyQueryUsing(fn (Builder $query): Builder => $query->with(['song', 'set', 'slots.part', 'slots.person']))
            ->defaultSort('position')
            ->paginated(false)
            ->columns([
                TextColumn::make('song.title')
                    ->label('Song')
                    ->weight('semibold')
                    ->description(fn (SetSong $record): string => collect([$record->song->artist, $record->notes])->filter()->join(' · ')),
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
                TrashedFilter::make()->label('Deleted'),
            ])
            ->headerActions([
                Action::make('addSong')
                    ->label('Add a song')
                    ->schema([SheetPickers::song()])
                    ->action(function (array $data, AddSong $songs): void {
                        /** @var Set $set */
                        $set = $this->getOwnerRecord();
                        $song = Song::query()->findOrFail($data['song_id']);
                        $songs->handle(auth()->user(), $set, $song, correcting: true);
                        Notification::make()->title("Added {$song->title} to {$set->name}")->success()->send();
                    }),
            ])
            ->recordActions([SongActions::menu()]);
    }
}
