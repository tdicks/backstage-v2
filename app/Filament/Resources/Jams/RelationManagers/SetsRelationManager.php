<?php

namespace App\Filament\Resources\Jams\RelationManagers;

use App\Actions\Sets\RubOutSet;
use App\Models\Set;
use Filament\Actions\Action;
use Filament\Notifications\Notification;
use Filament\Resources\RelationManagers\RelationManager;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Filters\TrashedFilter;
use Filament\Tables\Table;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\SoftDeletingScope;

/** The jam's sets, rubbed-out ones too, which can be brought back long after Undo has gone. */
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
                        default => null,
                    })
                    ->color(fn (?string $state): string => $state === 'Rubbed out' ? 'danger' : 'gray'),
                TextColumn::make('set_songs_count')->label('Songs')->visibleFrom('md'),
                TextColumn::make('deleted_at')->label('Rubbed out')->dateTime('j M H:i')->placeholder('—')->visibleFrom('md'),
            ])
            ->filters([TrashedFilter::make()->label('Rubbed out')])
            ->recordActions([
                Action::make('bringBack')
                    ->label('Bring back')
                    ->icon('heroicon-o-arrow-path')
                    ->visible(fn (Set $record): bool => $record->trashed())
                    ->action(function (Set $record): void {
                        app(RubOutSet::class)->undo(auth()->user(), $record);
                        Notification::make()->title("{$record->name} is back")->success()->send();
                    }),
            ]);
    }
}
