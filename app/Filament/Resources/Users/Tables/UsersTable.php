<?php

namespace App\Filament\Resources\Users\Tables;

use App\Actions\People\BringBackMember;
use App\Actions\People\HideMember;
use App\Actions\People\MemberPermissions;
use App\Actions\People\MergeMembers;
use App\Actions\People\PeoplePhotos;
use App\Actions\People\RemoveMember;
use App\Filament\Resources\Refusal;
use App\Filament\Resources\Users\Actions\EditMemberDetails;
use App\Models\User;
use Filament\Actions\Action;
use Filament\Actions\ActionGroup;
use Filament\Actions\ViewAction;
use Filament\Forms\Components\Select;
use Filament\Forms\Components\TextInput;
use Filament\Notifications\Notification;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Table;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\Password;

/**
 * Members: who's in Backstage and what state their account is in. On a phone only the name (with
 * the email under it) and status show; the rest appears on wider screens.
 */
class UsersTable
{
    public static function configure(Table $table): Table
    {
        return $table
            ->modifyQueryUsing(fn (Builder $query): Builder => $query->with(['person.parts', 'invitedBy']))
            ->defaultSort('name')
            ->columns([
                TextColumn::make('name')
                    ->searchable()
                    ->sortable()
                    ->weight('semibold')
                    ->description(fn (User $record): string => $record->email),
                TextColumn::make('status')
                    ->state(fn (User $record): array => self::statuses($record))
                    ->badge()
                    ->color(fn (string $state): string => match (true) {
                        $state === 'Admin' => 'primary',
                        $state === 'Confirmed' => 'success',
                        str_starts_with($state, 'Confirm by') => 'warning',
                        in_array($state, ['Locked out', 'Removed'], true) => 'danger',
                        default => 'gray',
                    }),
                TextColumn::make('invitedBy.name')
                    ->label('Invited by')
                    ->placeholder('—')
                    ->visibleFrom('lg'),
                TextColumn::make('plays')
                    ->state(fn (User $record): string => $record->person->parts->pluck('name')->join(', '))
                    ->placeholder('—')
                    ->visibleFrom('lg'),
                TextColumn::make('created_at')
                    ->label('Joined')
                    ->date('j M Y')
                    ->sortable()
                    ->visibleFrom('md'),
                TextColumn::make('email')
                    ->searchable()
                    ->hidden(),
            ])
            ->recordActions([
                ActionGroup::make([
                    ViewAction::make(),
                    Action::make('resendConfirmation')
                        ->label('Send the confirm link again')
                        ->icon('heroicon-o-envelope')
                        ->visible(fn (User $record): bool => ! $record->isRemoved() && ! $record->isConfirmed())
                        ->action(function (User $record): void {
                            $record->sendEmailVerificationNotification();
                            Notification::make()->title("Sent the confirm link to {$record->email}")->success()->send();
                        }),
                    Action::make('sendLogInLink')
                        ->label('Email a log-in link')
                        ->icon('heroicon-o-key')
                        ->visible(fn (User $record): bool => ! $record->isRemoved())
                        ->action(function (User $record): void {
                            Password::broker()->sendResetLink(['email' => $record->email]);
                            Notification::make()->title("Sent a log-in link to {$record->email}")->success()->send();
                        }),
                    EditMemberDetails::make(),
                    Action::make('markConfirmed')
                        ->label('Mark email as confirmed')
                        ->icon('heroicon-o-check-badge')
                        ->visible(fn (User $record): bool => ! $record->isRemoved() && ! $record->isConfirmed())
                        ->requiresConfirmation()
                        ->modalDescription(fn (User $record): string => "Only if you know {$record->email} is theirs.")
                        ->action(fn (User $record): bool => $record->markEmailAsVerified()),
                    Action::make('toggleHidden')
                        ->label(fn (User $record): string => $record->person?->isHidden() ? 'Show in lists' : 'Hide from lists')
                        ->icon(fn (User $record): string => $record->person?->isHidden() ? 'heroicon-o-eye' : 'heroicon-o-eye-slash')
                        ->visible(fn (User $record): bool => ! $record->isRemoved())
                        ->requiresConfirmation(fn (User $record): bool => ! $record->person?->isHidden())
                        ->modalHeading(fn (User $record): string => "Hide {$record->name} from lists?")
                        ->modalDescription('For test accounts. Only admins will see them in People, going and playing lists, name pickers and Search everything. They still show on any sheet they’re on.')
                        ->modalSubmitActionLabel('Hide')
                        ->action(fn (User $record, HideMember $members): User => $record->person?->isHidden() ? $members->show($record) : $members->hide($record)),
                    Action::make('toggleInviting')
                        ->label(fn (User $record): string => $record->can_invite ? 'Turn off inviting' : 'Turn on inviting')
                        ->icon('heroicon-o-qr-code')
                        ->visible(fn (User $record): bool => ! $record->isRemoved())
                        ->action(fn (User $record, MemberPermissions $permissions): User => $permissions->setInviting($record, ! $record->can_invite)),
                    Action::make('toggleAdmin')
                        ->label(fn (User $record): string => $record->is_admin ? 'Stop being an admin' : 'Make admin')
                        ->icon('heroicon-o-shield-check')
                        ->visible(fn (User $record): bool => ! $record->isRemoved() && $record->isNot(auth()->user()))
                        ->requiresConfirmation()
                        ->action(fn (User $record, MemberPermissions $permissions, Action $action): User => Refusal::show($action, fn (): User => $permissions->setAdmin(auth()->user(), $record, ! $record->is_admin))),
                    Action::make('removePhoto')
                        ->label('Remove their photo')
                        ->icon('heroicon-o-photo')
                        ->visible(fn (User $record): bool => ! $record->isRemoved() && $record->person?->photo_path !== null)
                        ->requiresConfirmation()
                        ->modalDescription('Their initials show instead. They can add a new one.')
                        ->action(function (User $record): void {
                            app(PeoplePhotos::class)->forget($record->person);
                            Notification::make()->title('Photo removed.')->success()->send();
                        }),
                    Action::make('mergeInto')
                        ->label('Same person as…')
                        ->icon('heroicon-o-arrows-pointing-in')
                        ->visible(fn (User $record): bool => ! $record->isRemoved() && $record->isNot(auth()->user()))
                        ->modalHeading(fn (User $record): string => "Merge {$record->name} into another account")
                        ->modalDescription(fn (User $record): string => "For someone with two accounts. Everything {$record->name} has moves to the account you pick: parts on sets, the sets they run, jams they host, going, notices and what they play. Then this account ({$record->email}) is removed. The kept account keeps its own name, email, password and permissions.")
                        ->schema([
                            Select::make('kept_user_id')
                                ->label('Keep')
                                ->required()
                                ->searchable()
                                ->options(fn (User $record): array => User::query()->whereNull('removed_at')->whereKeyNot($record->id)->orderBy('name')->get()
                                    ->mapWithKeys(fn (User $user): array => [$user->id => "{$user->name} ({$user->email})"])->all()),
                        ])
                        ->modalSubmitActionLabel('Merge')
                        ->action(function (User $record, array $data, Action $action, MergeMembers $members): void {
                            $kept = User::query()->findOrFail($data['kept_user_id']);
                            $moved = Refusal::show($action, fn (): int => $members->handle(auth()->user(), $kept, $record));
                            Notification::make()->title("Merged into {$kept->name}")->body($moved === 1 ? '1 part on a set moved.' : "{$moved} parts on sets moved.")->success()->send();
                        }),
                    Action::make('remove')
                        ->label('Remove from Backstage…')
                        ->icon('heroicon-o-user-minus')
                        ->color('danger')
                        ->visible(fn (User $record): bool => ! $record->isRemoved() && $record->isNot(auth()->user()))
                        ->modalHeading(fn (User $record): string => "Remove {$record->name} from Backstage")
                        ->modalDescription('Their name becomes "Former member" on every sheet, their email, password, devices and notices are cleared, and they can\'t log in again. Past sets keep their slots. Bring back can reopen the account later under a new name and email, but what\'s cleared stays gone.')
                        ->schema([
                            TextInput::make('confirm_name')
                                ->label(fn (User $record): string => "Type {$record->name} to confirm")
                                ->required()
                                ->in(fn (User $record): array => [$record->name])
                                ->validationMessages(['in' => "That isn't their name."]),
                        ])
                        ->modalSubmitActionLabel('Remove')
                        ->action(function (User $record): void {
                            app(RemoveMember::class)->handle($record);
                            Notification::make()->title('Removed. They show as "Former member" now.')->success()->send();
                        }),
                    Action::make('bringBack')
                        ->label('Bring back…')
                        ->icon('heroicon-o-arrow-uturn-left')
                        ->visible(fn (User $record): bool => $record->isRemoved())
                        ->modalHeading('Bring back a removed member')
                        ->modalDescription('Their past sets and jams show under the name you enter. Their old details, bio, photo and the parts they play were cleared when they were removed, so they add those again. A link to choose a password goes to the email.')
                        ->schema([
                            TextInput::make('name')->required()->maxLength(60),
                            TextInput::make('email')->required()->email()->maxLength(255)
                                ->helperText('Only an address you know is theirs: it counts as confirmed.'),
                        ])
                        ->modalSubmitActionLabel('Bring back')
                        ->action(function (User $record, array $data, Action $action, BringBackMember $members): void {
                            Refusal::show($action, fn (): User => $members->handle($record, $data['name'], $data['email']));
                            Notification::make()->title("{$data['name']} is back. A link to choose a password went to {$record->email}.")->success()->send();
                        }),
                ]),
            ]);
    }

    /**
     * @return list<string>
     */
    private static function statuses(User $user): array
    {
        if ($user->isRemoved()) {
            return ['Removed'];
        }

        $statuses = $user->is_admin ? ['Admin'] : [];

        if ($user->isConfirmed()) {
            $statuses[] = 'Confirmed';
        } elseif ($user->isLockedOut()) {
            $statuses[] = 'Locked out';
        } else {
            $statuses[] = 'Confirm by '.$user->mustConfirmBy()?->format('j M');
        }

        if (! $user->can_invite) {
            $statuses[] = "Can't invite";
        }

        if ($user->person?->isHidden()) {
            $statuses[] = 'Hidden';
        }

        return $statuses;
    }
}
