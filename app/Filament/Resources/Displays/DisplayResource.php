<?php

namespace App\Filament\Resources\Displays;

use App\Actions\Displays\DeleteDisplay;
use App\Actions\Displays\ResetDisplayAddress;
use App\Actions\Displays\UpdateDisplay;
use App\Filament\Resources\Displays\Pages\ManageDisplays;
use App\Models\Display;
use App\Models\Venue;
use BackedEnum;
use Filament\Actions\Action;
use Filament\Actions\ActionGroup;
use Filament\Actions\EditAction;
use Filament\Forms\Components\Select;
use Filament\Forms\Components\TextInput;
use Filament\Forms\Components\Toggle;
use Filament\Notifications\Notification;
use Filament\Resources\Resource;
use Filament\Schemas\Schema;
use Filament\Support\Icons\Heroicon;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Table;
use Illuminate\Database\Eloquent\Builder;
use UnitEnum;

/**
 * Back office › Displays (agreed 2026-12-26, mock-up https://claude.ai/artifact/KHMYqMqL2wbwpBdNf1a4vH):
 * screens by the stage, each opened at its own address without signing in. Set which jams use
 * each one, copy or reset its address; the one logo they all show sits at the top of the page.
 */
class DisplayResource extends Resource
{
    protected static ?string $model = Display::class;

    protected static string|BackedEnum|null $navigationIcon = Heroicon::OutlinedTv;

    protected static string|UnitEnum|null $navigationGroup = 'Jams';

    protected static ?int $navigationSort = 3;

    protected static ?string $recordTitleAttribute = 'name';

    public static function form(Schema $schema): Schema
    {
        return $schema
            ->components([
                TextInput::make('name')->required()->maxLength(80)->placeholder('Stage laptop'),
                Toggle::make('is_default')
                    ->label('Any jam without its own display')
                    ->helperText('Only one display can be this. New jams anywhere get it unless their venue has one.'),
                Select::make('venue_ids')
                    ->label('Jams at these venues')
                    ->multiple()
                    ->options(fn (): array => Venue::query()->orderBy('name')->pluck('name', 'id')->all())
                    ->helperText("A venue belongs to one display. Each jam's settings can still pick another."),
            ])
            ->columns(1);
    }

    public static function table(Table $table): Table
    {
        return $table
            ->modifyQueryUsing(fn (Builder $query): Builder => $query->with('venues'))
            ->defaultSort('name')
            ->columns([
                TextColumn::make('name')
                    ->searchable()
                    ->sortable()
                    ->weight('semibold')
                    ->description(fn (Display $record): string => self::usedFor($record)),
                TextColumn::make('now_showing')
                    ->label('Now showing')
                    ->badge()
                    ->state(fn (Display $record): string => $record->jamToday()?->name ?? 'Logo')
                    ->color(fn (Display $record): string => $record->jamToday() === null ? 'gray' : 'danger'),
                TextColumn::make('address')
                    ->label('Address')
                    ->state(fn (Display $record): string => $record->address())
                    ->copyable()
                    ->copyMessage('Address copied')
                    ->fontFamily('mono')
                    ->limit(48)
                    ->visibleFrom('lg'),
            ])
            ->recordActions([
                ActionGroup::make([
                    EditAction::make()
                        ->fillForm(fn (Display $record): array => [
                            'name' => $record->name,
                            'is_default' => $record->is_default,
                            'venue_ids' => $record->venues->pluck('id')->all(),
                        ])
                        ->using(fn (Display $record, array $data): Display => app(UpdateDisplay::class)->handle(auth()->user(), $record, self::details($data))),
                    Action::make('open')
                        ->label('Open')
                        ->icon('heroicon-o-arrow-top-right-on-square')
                        ->url(fn (Display $record): string => $record->address(), shouldOpenInNewTab: true),
                    Action::make('resetAddress')
                        ->label('Reset the address')
                        ->icon('heroicon-o-arrow-path')
                        ->color('danger')
                        ->requiresConfirmation()
                        ->modalDescription('The old address stops working at once. Screens on it will say to ask an admin for the new one.')
                        ->modalSubmitActionLabel('Reset')
                        ->action(function (Display $record): void {
                            app(ResetDisplayAddress::class)->handle(auth()->user(), $record);
                            Notification::make()->title("New address for {$record->name}")->body('Copy it from the list and open it on the laptop.')->success()->send();
                        }),
                    Action::make('delete')
                        ->label('Delete')
                        ->icon('heroicon-o-trash')
                        ->color('danger')
                        ->requiresConfirmation()
                        ->modalDescription(fn (Display $record): string => "Jams and venues using {$record->name} are left without a display, and its address stops working.")
                        ->action(function (Display $record): void {
                            app(DeleteDisplay::class)->handle(auth()->user(), $record);
                            Notification::make()->title("{$record->name} deleted")->success()->send();
                        }),
                ]),
            ]);
    }

    /** "Any jam without its own · The Crown", or "No jams yet". */
    public static function usedFor(Display $display): string
    {
        $uses = collect([$display->is_default ? 'Any jam without its own' : null])
            ->merge($display->venues->sortBy('name')->pluck('name'))
            ->filter();

        return $uses->isEmpty() ? 'Only jams picked in their settings' : $uses->implode(' · ');
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{name: string, is_default: bool, venue_ids: list<int>}
     */
    public static function details(array $data): array
    {
        return [
            'name' => trim((string) $data['name']),
            'is_default' => (bool) ($data['is_default'] ?? false),
            'venue_ids' => array_values(array_map('intval', $data['venue_ids'] ?? [])),
        ];
    }

    public static function getPages(): array
    {
        return [
            'index' => ManageDisplays::route('/'),
        ];
    }
}
