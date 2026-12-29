<?php

namespace App\Filament\Resources\Asks;

use App\Actions\Sheet\AskToSwap;
use App\Filament\Resources\Asks\Pages\ManageSwapAsks;
use App\Filament\Resources\Refusal;
use App\Models\SwapAsk;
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
 * Back office › Asks for a part: members asking for a part someone else has, still waiting for an
 * answer. Cancel takes an ask away as if the asker had stopped asking; nobody is told.
 */
class SwapAskResource extends Resource
{
    protected static ?string $model = SwapAsk::class;

    protected static string|BackedEnum|null $navigationIcon = Heroicon::OutlinedArrowsRightLeft;

    protected static string|UnitEnum|null $navigationGroup = 'Jams';

    protected static ?string $navigationLabel = 'Asks for a part';

    protected static ?string $modelLabel = 'ask for a part';

    protected static ?string $pluralModelLabel = 'asks for a part';

    protected static ?int $navigationSort = 5;

    /** Waiting for an answer: not accepted or withdrawn, the same person still has the part, and the set is still to play. */
    public static function getEloquentQuery(): Builder
    {
        return parent::getEloquentQuery()
            ->whereNull('accepted_at')
            ->whereHas('slot', fn (Builder $slots) => AskColumns::onSetsStillToPlay($slots->whereColumn('slots.person_id', 'swap_asks.holder_person_id')));
    }

    public static function table(Table $table): Table
    {
        return $table
            ->modifyQueryUsing(fn (Builder $query): Builder => $query->with([...AskColumns::eagerLoad(), 'person', 'holder']))
            ->defaultSort('created_at', 'desc')
            ->columns([
                TextColumn::make('person.name')->label('Asked by')->weight('semibold')->searchable(),
                ...AskColumns::part(),
                TextColumn::make('holder.name')->label('Has the part'),
                TextColumn::make('created_at')->label('Asked')->since()->sortable(),
            ])
            ->recordActions([
                Action::make('cancel')
                    ->label('Cancel')
                    ->icon('heroicon-o-x-mark')
                    ->color('danger')
                    ->requiresConfirmation()
                    ->modalHeading(fn (SwapAsk $record): string => "Cancel {$record->person->name}’s ask")
                    ->modalDescription('The ask goes as if they had stopped asking. Nobody is told.')
                    ->action(function (Action $action, SwapAsk $record, AskToSwap $asks): void {
                        Refusal::show($action, fn () => $asks->cancel(auth()->user(), $record));
                        Notification::make()->title("Cancelled {$record->person->name}’s ask")->success()->send();
                    }),
            ]);
    }

    public static function getPages(): array
    {
        return ['index' => ManageSwapAsks::route('/')];
    }
}
