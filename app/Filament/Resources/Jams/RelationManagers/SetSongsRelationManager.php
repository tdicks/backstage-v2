<?php

namespace App\Filament\Resources\Jams\RelationManagers;

use App\Actions\Sets\RubOutSong;
use App\Models\SetSong;
use Filament\Actions\Action;
use Filament\Notifications\Notification;
use Filament\Resources\RelationManagers\RelationManager;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Filters\TrashedFilter;
use Filament\Tables\Table;
use Illuminate\Database\Eloquent\Builder;

/** Every song on the jam's sets, with rubbed-out songs that can be brought back. */
class SetSongsRelationManager extends RelationManager
{
    protected static string $relationship = 'setSongs';

    protected static ?string $title = 'Songs';

    public function table(Table $table): Table
    {
        return $table
            ->modifyQueryUsing(fn (Builder $query): Builder => $query->with(['song', 'set']))
            ->columns([
                TextColumn::make('song.title')
                    ->label('Song')
                    ->weight('semibold')
                    ->description(fn (SetSong $record): string => $record->song->artist),
                TextColumn::make('set.name')->label('Set'),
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
            ->filters([TrashedFilter::make()->label('Rubbed out')])
            ->recordActions([
                Action::make('bringBack')
                    ->label('Bring back')
                    ->icon('heroicon-o-arrow-path')
                    ->visible(fn (SetSong $record): bool => $record->trashed())
                    ->action(function (SetSong $record): void {
                        app(RubOutSong::class)->undo(auth()->user(), $record);
                        Notification::make()->title("{$record->song->title} is back on {$record->set->name}")->success()->send();
                    }),
            ]);
    }
}
