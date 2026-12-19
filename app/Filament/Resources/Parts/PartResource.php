<?php

namespace App\Filament\Resources\Parts;

use App\Actions\Parts\MergeParts;
use App\Filament\Resources\Parts\Pages\ManageParts;
use App\Models\Part;
use BackedEnum;
use Filament\Actions\Action;
use Filament\Actions\ActionGroup;
use Filament\Actions\BulkAction;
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
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Arr;
use Illuminate\Validation\Rules\Unique;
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
                TextInput::make('name')
                    ->required()
                    ->maxLength(40)
                    ->unique(ignoreRecord: true, modifyRuleUsing: fn (Unique $rule): Unique => $rule->where('is_active', true)),
                Toggle::make('is_standard')
                    ->label('Standard')
                    ->helperText('Offered first, as a chip, in What you play and when adding parts.'),
                Toggle::make('is_default')
                    ->label('Default for new songs')
                    ->helperText('A song new to the songbook starts with these parts.'),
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
                TextColumn::make('kind')
                    ->label('')
                    ->state(fn (Part $record): array => array_values(array_filter([
                        $record->is_standard ? 'Standard' : null,
                        $record->is_default ? 'Default' : null,
                        $record->mergedInto ? 'Merged into '.$record->mergedInto->name : null,
                        ! $record->is_active && ! $record->mergedInto ? 'Retired' : null,
                    ])))
                    ->badge()
                    ->color(fn (string $state): string => match ($state) {
                        'Standard' => 'primary',
                        'Default' => 'success',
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
                        ->fillForm(fn (Part $record): array => [...$record->only(['name', 'is_standard', 'is_default']), 'clashes' => $record->clashIds()])
                        ->using(function (Part $record, array $data): Part {
                            $record->update(Arr::only($data, ['name', 'is_standard', 'is_default']));
                            $record->setClashes(array_map('intval', $data['clashes'] ?? []));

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
                        ->modalDescription('It stops being offered. Sheets and people that already have it keep it, and writing it in again brings it back.')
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

    public static function getPages(): array
    {
        return [
            'index' => ManageParts::route('/'),
        ];
    }

    /** "Can't be played with: Drums", under the part's name. */
    private static function clashLine(Part $part): ?string
    {
        $names = Part::query()->whereKey($part->clashIds())->orderBy('name')->pluck('name');

        return $names->isEmpty() ? null : "Can't be played with: ".$names->join(', ');
    }
}
