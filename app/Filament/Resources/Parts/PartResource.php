<?php

namespace App\Filament\Resources\Parts;

use App\Actions\Parts\MergeParts;
use App\Filament\Resources\Parts\Pages\ManageParts;
use App\Filament\Resources\SavedSince;
use App\Models\Part;
use BackedEnum;
use Closure;
use Filament\Actions\Action;
use Filament\Actions\ActionGroup;
use Filament\Actions\BulkAction;
use Filament\Actions\EditAction;
use Filament\Forms\Components\Select;
use Filament\Forms\Components\TextInput;
use Filament\Forms\Components\Toggle;
use Filament\Notifications\Notification;
use Filament\Resources\Resource;
use Filament\Schemas\Components\Utilities\Get;
use Filament\Schemas\Components\Utilities\Set;
use Filament\Schemas\Schema;
use Filament\Support\Icons\Heroicon;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Table;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Arr;
use UnitEnum;

/**
 * Back office › Parts: the crowdsourced list of what people play. Merge near-duplicates, promote
 * written-in parts to standard, choose the default parts for new songs, and set which parts one
 * person can't play together on a song.
 */
class PartResource extends Resource
{
    protected static ?string $model = Part::class;

    protected static string|BackedEnum|null $navigationIcon = Heroicon::OutlinedMusicalNote;

    protected static string|UnitEnum|null $navigationGroup = 'Songbook';

    protected static ?int $navigationSort = 2;

    public static function form(Schema $schema): Schema
    {
        return $schema
            ->components([
                SavedSince::field(),
                TextInput::make('name')
                    ->required()
                    ->maxLength(40)
                    ->rule(fn (?Part $record): Closure => self::unclaimed($record)),
                TextInput::make('short_name')
                    ->label('Short name')
                    ->helperText('For the sheet\'s notes and other tight spots, up to '.Part::SHORT_NAME_MAX.' characters. Leave empty to use the name.')
                    ->maxLength(Part::SHORT_NAME_MAX)
                    ->rule(fn (?Part $record): Closure => self::unclaimed($record)),
                TextInput::make('setup_seconds')
                    ->label('Setting up (seconds)')
                    ->helperText('Between songs, how long someone takes to get going on this part: plugging in, tuning, getting comfortable. For estimated times.')
                    ->numeric()->minValue(0)->maxValue(600)->default(60)->required(),
                TextInput::make('clear_seconds')
                    ->label('Clearing off (seconds)')
                    ->helperText('How long someone takes to come off it, before the next person can set up.')
                    ->numeric()->minValue(0)->maxValue(600)->default(0)->required(),
                Toggle::make('is_standard')
                    ->label('Standard')
                    ->helperText('Offered first, as a chip, in What you play and when adding parts.'),
                Toggle::make('is_default')
                    ->label('Default for new songs')
                    ->helperText('A song new to the songbook starts with these parts.'),
                Select::make('copy_clashes_from')
                    ->label('Copy clashes from…')
                    ->helperText('Adds that part\'s clashes below, e.g. fiddle plays like lead guitar.')
                    ->placeholder('Pick a part that plays alike')
                    ->dehydrated(false)
                    ->live()
                    ->options(fn (?Part $record): array => Part::query()
                        ->where('is_active', true)
                        ->when($record, fn (Builder $query) => $query->whereKeyNot($record->id))
                        ->orderBy('position')
                        ->orderBy('name')
                        ->pluck('name', 'id')
                        ->all())
                    ->afterStateUpdated(function (mixed $state, Get $get, Set $set, ?Part $record): void {
                        $from = $state ? Part::query()->find($state) : null;

                        if ($from === null) {
                            return;
                        }

                        $copied = array_diff($from->clashIds(), [$record?->id]);
                        $set('clashes', array_values(array_unique([...array_map('intval', $get('clashes') ?? []), ...$copied])));
                        $set('copy_clashes_from', null);
                    }),
                Select::make('clashes')
                    ->label("Can't be played with")
                    ->helperText('One person can\'t play these on the same song, e.g. drums and lead vocals.')
                    ->multiple()
                    ->options(fn (?Part $record): array => Part::query()
                        ->where('is_active', true)
                        ->when($record, fn (Builder $query) => $query->whereKeyNot($record->id))
                        ->orderBy('position')
                        ->orderBy('name')
                        ->pluck('name', 'id')
                        ->all()),
            ])
            ->columns(1);
    }

    public static function table(Table $table): Table
    {
        return $table
            ->modifyQueryUsing(fn (Builder $query): Builder => $query->with(['addedBy', 'mergedInto'])->withCount(['players', 'slots']))
            ->defaultSort(fn (Builder $query): Builder => $query->orderByDesc('is_standard')->orderBy('position')->orderBy('name'))
            ->columns([
                TextColumn::make('name')
                    ->searchable()
                    ->sortable()
                    ->weight('semibold')
                    ->description(fn (Part $record): ?string => self::clashLine($record)),
                TextColumn::make('short_name')
                    ->label('Short name')
                    ->placeholder('—'),
                TextColumn::make('kind')
                    ->label('')
                    ->state(fn (Part $record): array => array_values(array_filter([
                        $record->is_standard ? 'Standard' : null,
                        $record->is_default ? 'Default' : null,
                        $record->mergedInto ? 'Merged into '.$record->mergedInto->name : null,
                        ! $record->is_active && ! $record->mergedInto ? 'Retired' : null,
                        $record->is_active && $record->clashes_reviewed_at === null && $record->clashIds() === [] ? 'Clashes to check' : null,
                    ])))
                    ->badge()
                    ->color(fn (string $state): string => match ($state) {
                        'Standard' => 'primary',
                        'Default' => 'success',
                        'Clashes to check' => 'warning',
                        default => 'gray',
                    }),
                TextColumn::make('players_count')
                    ->label('Players')
                    ->sortable()
                    ->visibleFrom('md'),
                TextColumn::make('slots_count')
                    ->label('On sheets')
                    ->sortable()
                    ->visibleFrom('md'),
                TextColumn::make('addedBy.name')
                    ->label('Added by')
                    ->placeholder('—')
                    ->visibleFrom('lg'),
            ])
            ->recordActions([
                ActionGroup::make([
                    EditAction::make()
                        ->visible(fn (Part $record): bool => $record->is_active)
                        ->before(fn (EditAction $action, Part $record, array $data) => SavedSince::check($action, $record, $data, 'part'))
                        ->fillForm(fn (Part $record): array => [...$record->only(['name', 'short_name', 'setup_seconds', 'clear_seconds', 'is_standard', 'is_default']), 'clashes' => $record->clashIds()])
                        ->using(function (Part $record, array $data): Part {
                            $record->update(Arr::only($data, ['name', 'short_name', 'setup_seconds', 'clear_seconds', 'is_standard', 'is_default']));
                            $record->setClashes(array_map('intval', $data['clashes'] ?? []));
                            $record->forceFill(['clashes_reviewed_at' => now()])->save();

                            return $record;
                        }),
                    Action::make('mergeInto')
                        ->label('Merge into…')
                        ->icon('heroicon-o-arrows-pointing-in')
                        ->visible(fn (Part $record): bool => $record->is_active)
                        ->modalDescription(fn (Part $record): string => "Everyone who plays {$record->name}, its slots on sheets and songs' usual parts move to the part you pick. {$record->name} is retired.")
                        ->schema([
                            Select::make('kept_part_id')
                                ->label('Keep')
                                ->required()
                                ->searchable()
                                ->options(fn (Part $record): array => Part::query()->where('is_active', true)->whereKeyNot($record->id)->orderBy('name')->pluck('name', 'id')->all()),
                        ])
                        ->modalSubmitActionLabel('Merge')
                        ->action(function (Part $record, array $data): void {
                            $kept = Part::query()->findOrFail($data['kept_part_id']);
                            app(MergeParts::class)->handle($kept, collect([$record]));
                            Notification::make()->title("Merged {$record->name} into {$kept->name}")->success()->send();
                        }),
                    Action::make('retire')
                        ->label('Retire')
                        ->icon('heroicon-o-archive-box')
                        ->visible(fn (Part $record): bool => $record->is_active)
                        ->requiresConfirmation()
                        ->modalDescription('The part stops being offered. Sheets and people that already have this part keep it, and writing the name in again brings the part back.')
                        ->action(fn (Part $record): bool => $record->forceFill(['is_active' => false, 'is_default' => false])->save()),
                    Action::make('bringBack')
                        ->label('Bring back')
                        ->icon('heroicon-o-arrow-uturn-left')
                        ->visible(fn (Part $record): bool => ! $record->is_active && $record->merged_into_part_id === null)
                        ->action(fn (Part $record): bool => $record->forceFill(['is_active' => true])->save()),
                ]),
            ])
            ->toolbarActions([
                BulkAction::make('merge')
                    ->label('Merge into one')
                    ->icon('heroicon-o-arrows-pointing-in')
                    ->modalHeading(fn (Collection $records): string => 'Merge '.$records->count().' parts')
                    ->modalDescription('Everyone who plays them, every slot on a sheet and every song\'s usual parts move to the one you keep. The others are retired.')
                    ->schema(fn (Collection $records): array => [
                        Select::make('kept_part_id')
                            ->label('Keep')
                            ->required()
                            ->options($records->where('is_active', true)->pluck('name', 'id')->all()),
                    ])
                    ->modalSubmitActionLabel('Merge')
                    ->deselectRecordsAfterCompletion()
                    ->action(function (Collection $records, array $data): void {
                        $kept = $records->firstWhere('id', (int) $data['kept_part_id']);
                        app(MergeParts::class)->handle($kept, $records->where('is_active', true));
                        Notification::make()->title("Merged into {$kept->name}")->success()->send();
                    }),
            ]);
    }

    /** Written-in parts waiting for someone to set their clashes. */
    public static function getNavigationBadge(): ?string
    {
        $count = Part::query()->clashesToCheck()->count();

        return $count > 0 ? (string) $count : null;
    }

    public static function getNavigationBadgeColor(): string
    {
        return 'warning';
    }

    public static function getNavigationBadgeTooltip(): string
    {
        return 'Parts with no clashes set';
    }

    public static function getPages(): array
    {
        return [
            'index' => ManageParts::route('/'),
        ];
    }

    /**
     * Fails when another part in use already goes by this name, as its name or its short name.
     *
     * @return Closure(string, mixed, Closure): void
     */
    private static function unclaimed(?Part $record): Closure
    {
        return function (string $attribute, mixed $value, Closure $fail) use ($record): void {
            $value = trim((string) $value);

            if ($value === '') {
                return;
            }

            $other = Part::named($value)
                ->where('is_active', true)
                ->first(fn (Part $part): bool => $part->id !== $record?->id);

            if ($other !== null) {
                $fail('There\'s already a part called '.$other->name.($other->short_name ? " ({$other->short_name})" : '').'.');
            }
        };
    }

    /** "Can't be played with: Drums", under the part's name. */
    private static function clashLine(Part $part): ?string
    {
        $names = Part::query()->whereKey($part->clashIds())->orderBy('name')->pluck('name');

        return $names->isEmpty() ? null : "Can't be played with: ".$names->join(', ');
    }
}
