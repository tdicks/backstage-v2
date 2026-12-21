<?php

namespace App\Filament\Resources\Jams;

use App\Actions\Jams\DeleteJam;
use App\Actions\Jams\RestoreJam;
use App\Actions\Jams\RunTheNight;
use App\Enums\JamStatus;
use App\Filament\Resources\Jams\Pages\EditJam;
use App\Filament\Resources\Jams\Pages\ListJams;
use App\Filament\Resources\Jams\RelationManagers\AttendancesRelationManager;
use App\Filament\Resources\Jams\RelationManagers\SetSongsRelationManager;
use App\Filament\Resources\Jams\RelationManagers\SetsRelationManager;
use App\Filament\Resources\Jams\Schemas\JamForm;
use App\Filament\Resources\Jams\Tables\JamsTable;
use App\Models\Jam;
use BackedEnum;
use Filament\Actions\Action;
use Filament\Forms\Components\Radio;
use Filament\Forms\Components\Toggle;
use Filament\Notifications\Notification;
use Filament\Resources\Resource;
use Filament\Schemas\Schema;
use Filament\Support\Icons\Heroicon;
use Filament\Tables\Table;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\SoftDeletingScope;
use UnitEnum;

/**
 * Back office › Jams: every jam, finished and deleted ones too. Fix details, put a jam's state
 * right (open a finished jam again, finish it, or put it back to upcoming), bring back a deleted
 * jam, and see who was there and what was rubbed out. Jams are added in the app.
 */
class JamResource extends Resource
{
    protected static ?string $model = Jam::class;

    protected static string|BackedEnum|null $navigationIcon = Heroicon::OutlinedCalendarDays;

    protected static string|UnitEnum|null $navigationGroup = 'Jams';

    protected static ?int $navigationSort = 1;

    protected static ?string $recordTitleAttribute = 'name';

    public static function form(Schema $schema): Schema
    {
        return JamForm::configure($schema);
    }

    public static function table(Table $table): Table
    {
        return JamsTable::configure($table);
    }

    public static function getRelations(): array
    {
        return [
            AttendancesRelationManager::class,
            SetsRelationManager::class,
            SetSongsRelationManager::class,
        ];
    }

    public static function getPages(): array
    {
        return [
            'index' => ListJams::route('/'),
            'edit' => EditJam::route('/{record}/edit'),
        ];
    }

    public static function getRecordRouteBindingEloquentQuery(): Builder
    {
        return parent::getRecordRouteBindingEloquentQuery()->withoutGlobalScopes([SoftDeletingScope::class]);
    }

    /**
     * Putting a jam's state right, through the same rules as the app. Used on the table and the
     * edit page.
     *
     * @return list<Action>
     */
    public static function stateActions(): array
    {
        return [
            Action::make('openAgain')
                ->label('Open again')
                ->icon('heroicon-o-arrow-uturn-left')
                ->visible(fn (Jam $record): bool => $record->status === JamStatus::Finished && ! $record->trashed())
                ->modalDescription('The jam stops being a finished record and can be written on again.')
                ->schema([
                    Radio::make('to')
                        ->label('Put it back')
                        ->options([JamStatus::InSession->value => 'In session', JamStatus::Upcoming->value => 'Upcoming'])
                        ->default(JamStatus::InSession->value)
                        ->required(),
                    Toggle::make('open_sign_ups')->label('Open sign-ups again'),
                ])
                ->modalSubmitActionLabel('Open again')
                ->action(function (Jam $record, array $data): void {
                    app(RunTheNight::class)->reopen(auth()->user(), $record, JamStatus::from($data['to']), (bool) ($data['open_sign_ups'] ?? false));
                    Notification::make()->title("{$record->name} is open again")->success()->send();
                }),
            Action::make('finish')
                ->label('Finish')
                ->icon('heroicon-o-flag')
                ->visible(fn (Jam $record): bool => $record->status === JamStatus::InSession && ! $record->trashed())
                ->requiresConfirmation()
                ->modalDescription('Finishing locks the sheet: only admins can change the sheet after.')
                ->action(function (Jam $record): void {
                    app(RunTheNight::class)->finish(auth()->user(), $record);
                    Notification::make()->title("{$record->name} finished")->success()->send();
                }),
            Action::make('backToUpcoming')
                ->label('Back to upcoming')
                ->icon('heroicon-o-backward')
                ->visible(fn (Jam $record): bool => $record->status === JamStatus::InSession && ! $record->trashed())
                ->requiresConfirmation()
                ->modalDescription('For a jam that went live by mistake. Songs already ticked off stay ticked off.')
                ->action(function (Jam $record): void {
                    app(RunTheNight::class)->unstart(auth()->user(), $record);
                    Notification::make()->title("{$record->name} is upcoming again")->success()->send();
                }),
            Action::make('delete')
                ->label('Delete')
                ->icon('heroicon-o-trash')
                ->color('danger')
                ->visible(fn (Jam $record): bool => ! $record->trashed())
                ->requiresConfirmation()
                ->modalDescription('Deletes the jam and its sets. Everyone going or on a set is told, unless the jam was in the past. Bring the jam back from Deleted.')
                ->action(function (Jam $record): void {
                    app(DeleteJam::class)->handle(auth()->user(), $record);
                    Notification::make()->title("{$record->name} deleted")->success()->send();
                }),
            Action::make('restore')
                ->label('Bring back')
                ->icon('heroicon-o-arrow-path')
                ->visible(fn (Jam $record): bool => $record->trashed())
                ->requiresConfirmation()
                ->modalDescription('Brings the jam back with the sets deleted along with the jam.')
                ->action(function (Jam $record): void {
                    app(RestoreJam::class)->handle(auth()->user(), $record);
                    Notification::make()->title("{$record->name} is back")->success()->send();
                }),
        ];
    }
}
