<?php

namespace App\Filament\Resources\Jams\RelationManagers;

use App\Actions\Jams\CheckIn;
use App\Actions\Jams\SetAttendance;
use App\Enums\AttendanceStatus;
use App\Filament\Resources\Jams\Schemas\SheetPickers;
use App\Models\Attendance;
use App\Models\Jam;
use App\Models\Person;
use Filament\Actions\Action;
use Filament\Forms\Components\Radio;
use Filament\Forms\Components\Select;
use Filament\Forms\Components\TextInput;
use Filament\Notifications\Notification;
use Filament\Resources\RelationManagers\RelationManager;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Filters\TernaryFilter;
use Filament\Tables\Table;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\Gate;

/** Who was there: everyone's answer to "Are you going?" and when they checked in. */
class AttendancesRelationManager extends RelationManager
{
    protected static string $relationship = 'attendances';

    protected static ?string $title = 'Who was there';

    public function table(Table $table): Table
    {
        return $table
            ->modifyQueryUsing(fn (Builder $query): Builder => $query->with('person'))
            ->defaultSort('checked_in_at', 'desc')
            ->columns([
                TextColumn::make('person.name')
                    ->label('Name')
                    ->searchable()
                    ->weight('semibold')
                    ->description(fn (Attendance $record): string => $record->person->isGuest() ? 'Guest' : 'Member'),
                TextColumn::make('status')
                    ->label('Going?')
                    ->formatStateUsing(fn (AttendanceStatus $state): string => self::answerLabel($state)),
                TextColumn::make('checked_in_at')
                    ->label('Checked in')
                    ->dateTime('H:i', (string) config('app.jam_timezone'))
                    ->placeholder('—')
                    ->sortable(),
            ])
            ->filters([
                TernaryFilter::make('here')
                    ->label('Checked in')
                    ->queries(
                        true: fn (Builder $query): Builder => $query->whereNotNull('checked_in_at'),
                        false: fn (Builder $query): Builder => $query->whereNull('checked_in_at'),
                    ),
            ])
            ->headerActions([
                Action::make('setAnswer')
                    ->label('Set someone’s answer')
                    ->visible(fn (): bool => ! $this->jam()->trashed())
                    ->modalDescription('Answers "Are you going?" for a member, as they would in the app.')
                    ->schema([
                        SheetPickers::member('person_id', 'Member')->required(),
                        self::answer(),
                    ])
                    ->action(function (array $data, SetAttendance $attendances): void {
                        $person = Person::query()->findOrFail($data['person_id']);
                        $attendances->handle(auth()->user(), $this->jam(), AttendanceStatus::from($data['status']), for: $person);
                        Notification::make()->title("{$person->name}: ".self::answerLabel(AttendanceStatus::from($data['status'])))->success()->send();
                    }),
                Action::make('checkSomeoneIn')
                    ->label('Check someone in')
                    ->visible(fn (): bool => $this->canCheckIn())
                    ->schema([
                        Select::make('person_id')
                            ->label('Member')
                            ->required()
                            ->searchable()
                            ->getSearchResultsUsing(fn (string $search): array => Person::query()
                                ->whereNotNull('user_id')
                                ->whereNull('anonymised_at')
                                ->where('name', 'like', "%{$search}%")
                                ->orderBy('name')
                                ->limit(20)
                                ->pluck('name', 'id')
                                ->all())
                            ->getOptionLabelUsing(fn (mixed $value): ?string => Person::query()->find($value)?->name),
                    ])
                    ->action(function (array $data): void {
                        $person = Person::query()->findOrFail($data['person_id']);
                        app(CheckIn::class)->handle(auth()->user(), $this->jam(), $person);
                        Notification::make()->title("Checked {$person->name} in")->success()->send();
                    }),
                Action::make('writeInGuest')
                    ->label('Write in a guest')
                    ->visible(fn (): bool => $this->canCheckIn())
                    ->schema([TextInput::make('name')->required()->maxLength(60)])
                    ->action(function (array $data): void {
                        $guest = app(CheckIn::class)->writeInGuest(auth()->user(), $this->jam(), trim((string) $data['name']));
                        Notification::make()->title("Checked {$guest->name} in")->success()->send();
                    }),
            ])
            ->recordActions([
                Action::make('changeAnswer')
                    ->label('Change answer')
                    ->icon('heroicon-o-pencil-square')
                    ->visible(fn (Attendance $record): bool => ! $this->jam()->trashed() && ! $record->person->isGuest())
                    ->fillForm(fn (Attendance $record): array => ['status' => $record->status->value])
                    ->schema([self::answer()])
                    ->modalSubmitActionLabel('Save')
                    ->action(function (Attendance $record, array $data, SetAttendance $attendances): void {
                        $attendances->handle(auth()->user(), $this->jam(), AttendanceStatus::from($data['status']), for: $record->person);
                        Notification::make()->title("{$record->person->name}: ".self::answerLabel(AttendanceStatus::from($data['status'])))->success()->send();
                    }),
                Action::make('checkIn')
                    ->label('Check in')
                    ->icon('heroicon-o-check')
                    ->visible(fn (Attendance $record): bool => $record->checked_in_at === null && $this->canCheckIn())
                    ->action(fn (Attendance $record) => app(CheckIn::class)->handle(auth()->user(), $this->jam(), $record->person)),
                Action::make('checkOut')
                    ->label('Take check-in off')
                    ->icon('heroicon-o-x-mark')
                    ->visible(fn (Attendance $record): bool => $record->checked_in_at !== null && $this->canCheckIn())
                    ->action(fn (Attendance $record) => app(CheckIn::class)->checkOut(auth()->user(), $this->jam(), $record->person)),
            ]);
    }

    private static function answer(): Radio
    {
        return Radio::make('status')
            ->label('Going?')
            ->required()
            ->inline()
            ->options(collect(AttendanceStatus::cases())->mapWithKeys(fn (AttendanceStatus $status): array => [$status->value => self::answerLabel($status)])->all());
    }

    private static function answerLabel(AttendanceStatus $status): string
    {
        return match ($status) {
            AttendanceStatus::Coming => 'Going',
            AttendanceStatus::Maybe => 'Maybe',
            AttendanceStatus::NotComing => 'Not going',
        };
    }

    private function jam(): Jam
    {
        /** @var Jam $jam */
        $jam = $this->getOwnerRecord();

        return $jam;
    }

    /** While check-in is open, or afterwards to put a finished jam's record straight. */
    private function canCheckIn(): bool
    {
        return ! $this->jam()->trashed() && Gate::allows('checkInOthers', $this->jam());
    }
}
