<?php

namespace App\Filament\Resources\Venues;

use App\Actions\Venues\DeleteVenue;
use App\Actions\Venues\MergeVenues;
use App\Actions\Venues\UpdateVenue;
use App\Filament\Resources\SavedSince;
use App\Filament\Resources\Venues\Pages\ManageVenues;
use App\Models\Venue;
use BackedEnum;
use Filament\Actions\Action;
use Filament\Actions\ActionGroup;
use Filament\Actions\BulkAction;
use Filament\Actions\BulkActionGroup;
use Filament\Actions\EditAction;
use Filament\Forms\Components\Select;
use Filament\Forms\Components\TextInput;
use Filament\Forms\Components\TimePicker;
use Filament\Notifications\Notification;
use Filament\Resources\Resource;
use Filament\Schemas\Schema;
use Filament\Support\Icons\Heroicon;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Table;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use UnitEnum;

/**
 * Back office › Venues: the saved list jams pick from. Fix a name or address (it changes on every
 * jam there), merge duplicates, and delete ones no jam uses.
 */
class VenueResource extends Resource
{
    protected static ?string $model = Venue::class;

    protected static string|BackedEnum|null $navigationIcon = Heroicon::OutlinedMapPin;

    protected static string|UnitEnum|null $navigationGroup = 'Jams';

    protected static ?int $navigationSort = 2;

    protected static ?string $recordTitleAttribute = 'name';

    public static function form(Schema $schema): Schema
    {
        return $schema
            ->components([
                SavedSince::field(),
                TextInput::make('name')->required()->maxLength(80),
                TextInput::make('address')->label('Address, for the map')->maxLength(200),
                TimePicker::make('last_orders_at')
                    ->label('Last orders')
                    ->seconds(false)
                    ->helperText("Leave empty if the bar doesn't call last orders. Displays show a reminder 15 minutes before."),
            ])
            ->columns(1);
    }

    public static function table(Table $table): Table
    {
        return $table
            ->modifyQueryUsing(fn (Builder $query): Builder => $query->withCount(['jams' => fn (Builder $jams) => $jams->withTrashed()]))
            ->defaultSort('name')
            ->columns([
                TextColumn::make('name')
                    ->searchable(['name', 'address'])
                    ->sortable()
                    ->weight('semibold')
                    ->description(fn (Venue $record): ?string => collect([$record->address, $record->lastOrdersForPeople() === null ? null : 'Last orders '.$record->lastOrdersForPeople()])->filter()->implode(' · ') ?: null),
                TextColumn::make('jams_count')->label('Jams')->sortable(),
            ])
            ->recordActions([
                ActionGroup::make([
                    EditAction::make()
                        ->before(fn (EditAction $action, Venue $record, array $data) => SavedSince::check($action, $record, $data, 'venue'))
                        ->using(fn (Venue $record, array $data): Venue => app(UpdateVenue::class)->handle(auth()->user(), $record, [
                            'name' => trim((string) $data['name']),
                            'address' => $data['address'] ?? null,
                            'last_orders_at' => $data['last_orders_at'] ?? null,
                        ])),
                    Action::make('mergeInto')
                        ->label('Same venue as…')
                        ->icon('heroicon-o-arrows-pointing-in')
                        ->modalDescription(fn (Venue $record): string => "Every jam at {$record->name} moves to the venue you pick, and {$record->name} goes.")
                        ->schema(fn (Venue $record): array => [
                            Select::make('kept_venue_id')
                                ->label('Keep')
                                ->required()
                                ->options(Venue::query()->whereKeyNot($record->id)->orderBy('name')->pluck('name', 'id')->all()),
                        ])
                        ->modalSubmitActionLabel('Merge')
                        ->action(function (Venue $record, array $data): void {
                            $kept = Venue::query()->findOrFail($data['kept_venue_id']);
                            app(MergeVenues::class)->handle(auth()->user(), $kept, collect([$record]));
                            Notification::make()->title("Merged into {$kept->name}")->success()->send();
                        }),
                    Action::make('delete')
                        ->label('Delete')
                        ->icon('heroicon-o-trash')
                        ->color('danger')
                        ->visible(fn (Venue $record): bool => (int) $record->getAttribute('jams_count') === 0)
                        ->requiresConfirmation()
                        ->action(function (Venue $record): void {
                            app(DeleteVenue::class)->handle(auth()->user(), $record);
                            Notification::make()->title("{$record->name} deleted")->success()->send();
                        }),
                ]),
            ])
            ->toolbarActions([
                BulkActionGroup::make([
                    BulkAction::make('merge')
                        ->label('Merge into one')
                        ->icon('heroicon-o-arrows-pointing-in')
                        ->modalHeading(fn (Collection $records): string => 'Merge '.$records->count().' venues')
                        ->modalDescription('Every jam moves to the venue you keep. The others go.')
                        ->schema(fn (Collection $records): array => [
                            Select::make('kept_venue_id')
                                ->label('Keep')
                                ->required()
                                ->options($records->mapWithKeys(fn (Venue $venue): array => [$venue->id => $venue->name])->all()),
                        ])
                        ->modalSubmitActionLabel('Merge')
                        ->deselectRecordsAfterCompletion()
                        ->action(function (Collection $records, array $data): void {
                            $kept = $records->firstWhere('id', (int) $data['kept_venue_id']);
                            app(MergeVenues::class)->handle(auth()->user(), $kept, $records->toBase());
                            Notification::make()->title("Merged into {$kept->name}")->success()->send();
                        }),
                ]),
            ]);
    }

    public static function getPages(): array
    {
        return [
            'index' => ManageVenues::route('/'),
        ];
    }
}
