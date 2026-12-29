<?php

namespace App\Filament\Resources\Asks;

use App\Actions\Sheet\ChooseWhoPlays;
use App\Filament\Resources\Asks\Pages\ManageSlotAsks;
use App\Filament\Resources\Refusal;
use App\Models\SlotAsk;
use BackedEnum;
use Filament\Actions\Action;
use Filament\Notifications\Notification;
use Filament\Resources\Resource;
use Filament\Support\Icons\Heroicon;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Table;
use Illuminate\Database\Eloquent\Builder;
use UnitEnum;

/**
 * Back office › Asks to play: someone running a set asking a member to play a part, still waiting
 * for "I'm in". Cancel goes through the app's "Stop asking", so whoever runs the set is told.
 */
class SlotAskResource extends Resource
{
    protected static ?string $model = SlotAsk::class;

    protected static string|BackedEnum|null $navigationIcon = Heroicon::OutlinedHandRaised;

    protected static string|UnitEnum|null $navigationGroup = 'Jams';

    protected static ?string $navigationLabel = 'Asks to play';

    protected static ?string $modelLabel = 'ask to play';

    protected static ?string $pluralModelLabel = 'asks to play';

    protected static ?int $navigationSort = 6;

    /** Waiting for an answer: nobody has the part yet, and the set is still to play. */
    public static function getEloquentQuery(): Builder
    {
        return parent::getEloquentQuery()
            ->whereHas('slot', fn (Builder $slots) => AskColumns::onSetsStillToPlay($slots->whereNull('slots.person_id')));
    }

    public static function table(Table $table): Table
    {
        return $table
            ->modifyQueryUsing(fn (Builder $query): Builder => $query->with([...AskColumns::eagerLoad(), 'person', 'askedBy']))
            ->defaultSort('created_at', 'desc')
            ->columns([
                TextColumn::make('person.name')->label('Asked to play')->weight('semibold')->searchable(),
                ...AskColumns::part(),
                TextColumn::make('askedBy.name')->label('Asked by')->placeholder('—'),
                TextColumn::make('created_at')->label('Asked')->since()->sortable(),
            ])
            ->recordActions([
                Action::make('cancel')
                    ->label('Cancel')
                    ->icon('heroicon-o-x-mark')
                    ->color('danger')
                    ->requiresConfirmation()
                    ->modalHeading(fn (SlotAsk $record): string => "Stop asking {$record->person->name}")
                    ->modalDescription(fn (SlotAsk $record): string => "{$record->person->name} isn’t asked any more. Whoever runs the set is told.")
                    ->action(function (Action $action, SlotAsk $record, ChooseWhoPlays $whoPlays): void {
                        Refusal::show($action, fn () => $whoPlays->withdraw(auth()->user(), $record, correcting: true));
                        Notification::make()->title("Stopped asking {$record->person->name}")->success()->send();
                    }),
            ]);
    }

    public static function getPages(): array
    {
        return ['index' => ManageSlotAsks::route('/')];
    }
}
