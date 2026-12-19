<?php

namespace App\Filament\Resources\GuestNames;

use App\Actions\People\MatchGuest;
use App\Actions\People\MergeGuests;
use App\Filament\Resources\GuestNames\Pages\ManageGuestNames;
use App\Models\Person;
use App\Support\People\GuestNames;
use BackedEnum;
use Filament\Actions\Action;
use Filament\Actions\ActionGroup;
use Filament\Actions\BulkAction;
use Filament\Forms\Components\Select;
use Filament\Notifications\Notification;
use Filament\Resources\Resource;
use Filament\Support\Icons\Heroicon;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Table;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use UnitEnum;

/**
 * Back office › Guest names: names written onto sheets for people without an account, one row per
 * name. "This is…" moves a name's slots under a member; merging joins names that were one person.
 */
class GuestNameResource extends Resource
{
    protected static ?string $model = Person::class;

    protected static ?string $slug = 'guest-names';

    protected static ?string $modelLabel = 'guest name';

    protected static ?string $navigationLabel = 'Guest names';

    protected static string|BackedEnum|null $navigationIcon = Heroicon::OutlinedPencilSquare;

    protected static string|UnitEnum|null $navigationGroup = 'People';

    protected static ?int $navigationSort = 2;

    public static function getEloquentQuery(): Builder
    {
        return GuestNames::query();
    }

    public static function table(Table $table): Table
    {
        return $table
            ->defaultSort('name')
            ->columns([
                TextColumn::make('name')
                    ->label('Written in')
                    ->searchable()
                    ->sortable()
                    ->weight('semibold')
                    ->description(fn (Person $record): ?string => ($member = GuestNames::lookalike($record->name)) ? 'Looks like '.$member->name : null),
                TextColumn::make('slots')
                    ->state(fn (Person $record): int => GuestNames::stats()[GuestNames::key($record->name)]['slots'] ?? 0),
                TextColumn::make('jams')
                    ->state(fn (Person $record): int => GuestNames::stats()[GuestNames::key($record->name)]['jams'] ?? 0)
                    ->visibleFrom('md'),
                TextColumn::make('last')
                    ->label('Last jam')
                    ->state(fn (Person $record): ?string => GuestNames::stats()[GuestNames::key($record->name)]['last']?->format('j M Y'))
                    ->placeholder('—')
                    ->visibleFrom('md'),
            ])
            ->recordActions([
                ActionGroup::make([
                    Action::make('match')
                        ->label('This is…')
                        ->icon('heroicon-o-user')
                        ->modalHeading(fn (Person $record): string => "Who is “{$record->name}”?")
                        ->modalDescription(fn (Person $record): string => "Every slot written in as “{$record->name}” moves under the member's name, on every sheet. They're told.")
                        ->fillForm(fn (Person $record): array => ['member_person_id' => GuestNames::lookalike($record->name)?->id])
                        ->schema([
                            Select::make('member_person_id')
                                ->label('Member')
                                ->required()
                                ->searchable()
                                ->options(fn (): array => GuestNames::memberOptions()),
                        ])
                        ->modalSubmitActionLabel('Move their slots')
                        ->action(function (Person $record, array $data): void {
                            $member = Person::query()->findOrFail($data['member_person_id']);
                            $moved = app(MatchGuest::class)->handle(GuestNames::sameName($record), $member, auth()->user());
                            Notification::make()->title("Moved {$moved} ".str('slot')->plural($moved)." to {$member->name}")->success()->send();
                        }),
                    Action::make('mergeInto')
                        ->label('Same guest as…')
                        ->icon('heroicon-o-arrows-pointing-in')
                        ->modalDescription(fn (Person $record): string => "“{$record->name}” and the name you pick were one person. Their slots go under the name you pick.")
                        ->schema([
                            Select::make('kept_person_id')
                                ->label('Keep the name')
                                ->required()
                                ->searchable()
                                ->options(fn (Person $record): array => GuestNames::query()->whereKeyNot($record->id)->orderBy('name')->pluck('name', 'id')->all()),
                        ])
                        ->modalSubmitActionLabel('Merge')
                        ->action(function (Person $record, array $data): void {
                            $kept = Person::query()->findOrFail($data['kept_person_id']);
                            app(MergeGuests::class)->handle($kept, GuestNames::sameName($record)->merge(GuestNames::sameName($kept)));
                            Notification::make()->title("Merged into “{$kept->name}”")->success()->send();
                        }),
                ]),
            ])
            ->toolbarActions([
                BulkAction::make('merge')
                    ->label('Same guest: merge')
                    ->icon('heroicon-o-arrows-pointing-in')
                    ->modalHeading(fn (Collection $records): string => 'Merge '.$records->count().' guest names')
                    ->schema(fn (Collection $records): array => [
                        Select::make('kept_person_id')
                            ->label('Keep the name')
                            ->required()
                            ->options($records->pluck('name', 'id')->all()),
                    ])
                    ->modalSubmitActionLabel('Merge')
                    ->deselectRecordsAfterCompletion()
                    ->action(function (Collection $records, array $data): void {
                        $kept = $records->firstWhere('id', (int) $data['kept_person_id']);
                        app(MergeGuests::class)->handle($kept, $records->flatMap(fn (Person $guest) => GuestNames::sameName($guest)));
                        Notification::make()->title("Merged into “{$kept->name}”")->success()->send();
                    }),
            ]);
    }

    public static function getNavigationBadge(): ?string
    {
        $count = count(GuestNames::stats());

        return $count > 0 ? (string) $count : null;
    }

    public static function getNavigationBadgeTooltip(): string
    {
        return 'Guest names with slots on sheets';
    }

    public static function getPages(): array
    {
        return [
            'index' => ManageGuestNames::route('/'),
        ];
    }
}
