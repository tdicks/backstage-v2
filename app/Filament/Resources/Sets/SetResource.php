<?php

namespace App\Filament\Resources\Sets;

use App\Actions\Jams\RunTheNight;
use App\Actions\Sets\Helpers;
use App\Actions\Sets\MoveSetToJam;
use App\Actions\Sets\RubOutSet;
use App\Actions\Sets\UpdateSet;
use App\Enums\JamStatus;
use App\Exceptions\StaleVersion;
use App\Filament\Resources\Jams\Schemas\SheetPickers;
use App\Filament\Resources\Refusal;
use App\Filament\Resources\SavedSince;
use App\Filament\Resources\Sets\Pages\ManageSets;
use App\Filament\Resources\Sets\Pages\ViewSet;
use App\Filament\Resources\Sets\RelationManagers\SongsRelationManager;
use App\Models\Jam;
use App\Models\Person;
use App\Models\Set;
use BackedEnum;
use Filament\Actions\Action;
use Filament\Actions\ActionGroup;
use Filament\Forms\Components\Hidden;
use Filament\Forms\Components\Select;
use Filament\Forms\Components\Textarea;
use Filament\Forms\Components\TextInput;
use Filament\Forms\Components\TimePicker;
use Filament\Forms\Components\Toggle;
use Filament\Infolists\Components\TextEntry;
use Filament\Notifications\Notification;
use Filament\Resources\Resource;
use Filament\Schemas\Components\Section;
use Filament\Schemas\Schema;
use Filament\Support\Icons\Heroicon;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Table;
use Illuminate\Auth\Access\Response;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use UnitEnum;

/**
 * Back office › Sets: every set, scheduled or planned, including planned sets an admin isn't on.
 * Edit what the set's Options do in the app, who collaborates, and which jam it's on, through the
 * app's actions as corrections (agreed 2026-12-29). A set's page lists its songs, planned sets' too.
 */
class SetResource extends Resource
{
    protected static ?string $model = Set::class;

    protected static string|BackedEnum|null $navigationIcon = Heroicon::OutlinedQueueList;

    protected static string|UnitEnum|null $navigationGroup = 'Jams';

    protected static ?int $navigationSort = 2;

    protected static ?string $recordTitleAttribute = 'name';

    /** A set's page: what it is and where it is, then its songs. */
    public static function infolist(Schema $schema): Schema
    {
        return $schema
            ->components([
                Section::make()
                    ->columns(['md' => 2])
                    ->schema([
                        TextEntry::make('jam.name')
                            ->label('Jam')
                            ->placeholder('Planned, not on a jam')
                            ->state(fn (Set $record): ?string => $record->jam === null ? null : "{$record->jam->name} · {$record->jam->starts_on->format('D j M Y')}"),
                        TextEntry::make('owner.name')->label('Run by'),
                        TextEntry::make('collaborators.name')->label('Collaborators')->placeholder('—')->listWithLineBreaks(),
                        TextEntry::make('description')->label('About the set')->placeholder('—'),
                    ]),
            ])
            ->columns(1);
    }

    public static function table(Table $table): Table
    {
        return $table
            ->recordUrl(fn (Set $record): ?string => $record->trashed() ? null : self::getUrl('view', ['record' => $record]))
            ->modifyQueryUsing(fn (Builder $query): Builder => $query->with(['jam', 'owner', 'collaborators'])->withCount('setSongs'))
            ->defaultSort('updated_at', 'desc')
            ->columns([
                TextColumn::make('name')
                    ->searchable()
                    ->sortable()
                    ->weight('semibold')
                    ->description(fn (Set $record): string => collect([
                        'Run by '.($record->owner?->displayName() ?? 'nobody'),
                        $record->collaborators->isEmpty() ? null : 'with '.$record->collaborators->map(fn (Person $person): string => $person->displayName())->join(', ', ' and '),
                    ])->filter()->join(' ')),
                TextColumn::make('jam.name')
                    ->label('Jam')
                    ->placeholder('Planned, not on a jam')
                    ->description(fn (Set $record): ?string => $record->jam?->starts_on->format('D j M Y')),
                TextColumn::make('set_songs_count')->label('Songs')->sortable(),
            ])
            ->recordActions([
                ActionGroup::make([
                    self::edit(),
                    self::collaborators(),
                    self::move(),
                    Action::make('rubOut')
                        ->label('Delete')
                        ->icon('heroicon-o-trash')
                        ->color('danger')
                        ->requiresConfirmation()
                        ->modalDescription('The set\'s songs and names go too. Bring back puts everything back.')
                        ->visible(fn (Set $record): bool => ! $record->trashed())
                        ->action(function (Set $record, RubOutSet $sets): void {
                            $sets->handle(auth()->user(), $record, correcting: true);
                            Notification::make()->title("Deleted {$record->name}")->success()->send();
                        }),
                    Action::make('bringBack')
                        ->label('Bring back')
                        ->icon('heroicon-o-arrow-path')
                        ->visible(fn (Set $record): bool => $record->trashed())
                        ->action(function (Set $record, RubOutSet $sets): void {
                            $sets->undo(auth()->user(), $record);
                            Notification::make()->title("{$record->name} is back")->success()->send();
                        }),
                ]),
            ]);
    }

    /** What the set's Options change in the app: name, about, who runs it, taking names, featured, looking for performers, aimed time. */
    public static function edit(): Action
    {
        return Action::make('edit')
            ->label('Edit')
            ->icon('heroicon-o-pencil-square')
            ->visible(fn (Set $record): bool => ! $record->trashed())
            ->fillForm(fn (Set $record): array => [
                ...$record->only(['name', 'description', 'owner_person_id', 'is_taking_names', 'is_featured', 'is_looking_for_performers', 'version']),
                'aimed_at' => $record->aimed_at,
            ])
            ->schema([
                Hidden::make('version'),
                TextInput::make('name')->required()->maxLength(60),
                Textarea::make('description')->label('About the set')->rows(3)->maxLength(200),
                SheetPickers::member('owner_person_id', 'Run by')->required(),
                Toggle::make('is_taking_names')->label('Taking names'),
                Toggle::make('is_featured')
                    ->label('Featured')
                    ->helperText('Shows first in the list of sets, with a gold edge. The running order stays the same.')
                    ->visible(fn (Set $record): bool => $record->jam_id !== null),
                Toggle::make('is_looking_for_performers')
                    ->label('Looking for performers')
                    ->helperText('Everyone can see this planned set and sign up to its free parts.')
                    ->visible(fn (Set $record): bool => $record->jam_id === null),
                TimePicker::make('aimed_at')
                    ->label('Aim to go on at')
                    ->seconds(false)
                    ->helperText('Only an aim: the running order stays the same.')
                    ->visible(fn (Set $record): bool => $record->jam_id !== null),
            ])
            ->action(function (Action $action, Set $record, array $data, UpdateSet $sets, RunTheNight $night): void {
                try {
                    Refusal::show($action, fn () => DB::transaction(function () use ($record, $data, $sets, $night): void {
                        $sets->handle(auth()->user(), $record, (int) ($data['version'] ?? $record->version), [
                            'name' => trim($data['name']),
                            'description' => filled($data['description'] ?? null) ? trim($data['description']) : null,
                            'owner_person_id' => (int) $data['owner_person_id'],
                            'is_taking_names' => (bool) $data['is_taking_names'],
                            ...($record->jam_id === null
                                ? ['is_looking_for_performers' => (bool) ($data['is_looking_for_performers'] ?? false)]
                                : ['is_featured' => (bool) ($data['is_featured'] ?? false)]),
                        ], correcting: true);

                        if ($record->jam !== null) {
                            $aimedAt = filled($data['aimed_at'] ?? null) ? substr((string) $data['aimed_at'], 0, 5) : null;

                            if ($aimedAt !== ($record->aimed_at === null ? null : substr((string) $record->aimed_at, 0, 5))) {
                                $night->aim(auth()->user(), $record->jam, $record, $aimedAt);
                            }
                        }
                    }));
                } catch (StaleVersion) {
                    SavedSince::refuse('set');
                    $action->halt();
                }

                Notification::make()->title('Saved')->success()->send();
            });
    }

    /** Who collaborates: they can do everything the owner can, and are told when added or removed. */
    public static function collaborators(): Action
    {
        return Action::make('collaborators')
            ->label('Collaborators')
            ->icon('heroicon-o-user-group')
            ->visible(fn (Set $record): bool => ! $record->trashed())
            ->fillForm(fn (Set $record): array => ['person_ids' => $record->collaborators->pluck('id')->all()])
            ->schema([
                Select::make('person_ids')
                    ->label('Collaborators')
                    ->multiple()
                    ->searchable()
                    ->getSearchResultsUsing(fn (string $search): array => Person::query()
                        ->whereNotNull('user_id')
                        ->whereNull('anonymised_at')
                        ->where('name', 'like', "%{$search}%")
                        ->orderBy('name')
                        ->limit(20)
                        ->pluck('name', 'id')
                        ->all())
                    ->getOptionLabelsUsing(fn (array $values): array => Person::query()->whereKey($values)->pluck('name', 'id')->all()),
            ])
            ->modalSubmitActionLabel('Save')
            ->action(function (Action $action, Set $record, array $data, Helpers $helpers): void {
                $chosen = collect($data['person_ids'] ?? [])->map(fn (mixed $id): int => (int) $id);
                $current = $record->collaborators->pluck('id');

                Refusal::show($action, function () use ($record, $chosen, $current, $helpers): void {
                    Person::query()->whereKey($current->diff($chosen)->all())->get()
                        ->each(fn (Person $person) => $helpers->remove(auth()->user(), $record, $person, correcting: true));
                    Person::query()->whereKey($chosen->diff($current)->all())->get()
                        ->each(fn (Person $person) => $helpers->add(auth()->user(), $record, $person, correcting: true));
                });

                Notification::make()->title('Saved')->success()->send();
            });
    }

    /** Onto another jam, or off its jam back to planned. Its songs and names go with it. */
    public static function move(): Action
    {
        return Action::make('move')
            ->label('Move to a jam')
            ->icon('heroicon-o-arrow-right-circle')
            ->visible(fn (Set $record): bool => ! $record->trashed())
            ->fillForm(fn (Set $record): array => ['jam_id' => $record->jam_id])
            ->schema([
                Select::make('jam_id')
                    ->label('Jam')
                    ->placeholder('Planned, not on a jam')
                    ->searchable()
                    ->options(fn (): array => Jam::query()
                        ->orderByRaw('case when status = ? then 1 else 0 end', [JamStatus::Finished->value])
                        ->orderByDesc('starts_on')
                        ->limit(100)
                        ->get()
                        ->mapWithKeys(fn (Jam $jam): array => [$jam->id => "{$jam->name} · {$jam->starts_on->format('D j M Y')}"])
                        ->all()),
            ])
            ->modalDescription('Its songs and the names on them go with it. Whoever runs it is told.')
            ->modalSubmitActionLabel('Move')
            ->action(function (Action $action, Set $record, array $data, MoveSetToJam $moves): void {
                $jam = filled($data['jam_id'] ?? null) ? Jam::query()->findOrFail($data['jam_id']) : null;

                if ($jam?->id === $record->jam_id) {
                    Notification::make()->title('Nothing changed')->send();

                    return;
                }

                Refusal::show($action, fn () => DB::transaction(function () use ($record, $jam, $moves): void {
                    if ($record->jam_id !== null) {
                        $moves->takeOff(auth()->user(), $record, correcting: true);
                    }

                    if ($jam !== null) {
                        $moves->putOn(auth()->user(), $record->refresh(), $jam, correcting: true);
                    }
                }));

                Notification::make()->title($jam === null ? "{$record->name} is planned, not on a jam" : "Moved {$record->name} to {$jam->name}")->success()->send();
            });
    }

    /**
     * The back office opens any set, planned sets nobody asked the admin onto included: the app's
     * `view` rule keeps those private, so this checks the admin-only `correct` rule instead.
     */
    public static function getViewAuthorizationResponse(Model $record): Response
    {
        return Gate::inspect('correct', $record);
    }

    public static function getRelations(): array
    {
        return [SongsRelationManager::class];
    }

    public static function getPages(): array
    {
        return [
            'index' => ManageSets::route('/'),
            'view' => ViewSet::route('/{record}'),
        ];
    }
}
