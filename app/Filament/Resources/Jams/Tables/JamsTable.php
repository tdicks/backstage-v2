<?php

namespace App\Filament\Resources\Jams\Tables;

use App\Enums\JamStatus;
use App\Filament\Resources\Jams\JamResource;
use App\Models\Jam;
use Filament\Actions\ActionGroup;
use Filament\Actions\EditAction;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Table;
use Illuminate\Database\Eloquent\Builder;

class JamsTable
{
    public static function configure(Table $table): Table
    {
        return $table
            ->modifyQueryUsing(fn (Builder $query): Builder => $query
                ->withCount('sets')
                ->withListCounts()
                ->with(['venue', 'host']))
            ->defaultSort('starts_on', 'desc')
            ->columns([
                TextColumn::make('name')
                    ->searchable()
                    ->weight('semibold')
                    ->description(fn (Jam $record): string => collect([$record->starts_on->format('D j M Y'), $record->startTimeForPeople(), $record->venue?->name])->filter()->join(' · ')),
                TextColumn::make('status')
                    ->badge()
                    ->state(fn (Jam $record): string => $record->trashed() ? 'Deleted' : match ($record->status) {
                        JamStatus::Upcoming => 'Upcoming',
                        JamStatus::InSession => 'In session',
                        JamStatus::Finished => 'Finished',
                    })
                    ->color(fn (string $state): string => match ($state) {
                        'In session' => 'success',
                        'Deleted' => 'danger',
                        'Finished' => 'gray',
                        default => 'warning',
                    }),
                TextColumn::make('starts_on')->label('Date')->date('j M Y')->sortable()->visibleFrom('md'),
                TextColumn::make('host.name')->label('Host')->placeholder('—')->visibleFrom('lg'),
                TextColumn::make('sets_count')->label('Sets')->visibleFrom('md'),
                TextColumn::make('played_songs_count')->label('Played')->visibleFrom('lg'),
            ])
            ->recordActions([
                ActionGroup::make([
                    EditAction::make()->label('Open'),
                    ...JamResource::stateActions(),
                ]),
            ]);
    }
}
