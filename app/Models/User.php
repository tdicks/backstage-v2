<?php

namespace App\Models;

use App\Enums\NoticeGroup;
use App\Notifications\Account\ChooseNewPassword;
use App\Notifications\Account\ConfirmEmail;
use Carbon\CarbonInterface;
use Database\Factories\UserFactory;
use Filament\Models\Contracts\FilamentUser;
use Filament\Panel;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use NotificationChannels\WebPush\HasPushSubscriptions;

#[Fillable(['name', 'email', 'password'])]
#[Hidden(['password', 'remember_token'])]
/**
 * A login. Joining on your own means confirming your email before anything works; joining with a
 * member's invite gets you straight in, with two weeks to confirm (see isLockedOut).
 */
class User extends Authenticatable implements FilamentUser, MustVerifyEmail
{
    /** Days someone who joined with an invite can use Backstage before confirming their email. */
    public const int INVITED_DAYS_TO_CONFIRM = 14;

    /**
     * Column defaults, so a freshly made account has them before it's read back.
     *
     * @var array<string, mixed>
     */
    protected $attributes = [
        'pending_email' => null,
        'invited_by_user_id' => null,
        'can_invite' => true,
        'removed_at' => null,
        'tips' => null,
        'tips_seen' => null,
        'suggestions' => true,
    ];

    /** @use HasFactory<UserFactory> */
    use HasFactory, HasPushSubscriptions, Notifiable;

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'removed_at' => 'datetime',
            'password' => 'hashed',
            'is_admin' => 'boolean',
            'can_invite' => 'boolean',
            'notification_settings' => 'array',
            'tips' => 'boolean',
            'tips_seen' => 'array',
            'suggestions' => 'boolean',
        ];
    }

    /**
     * Who this account is on the sheet. Every account has exactly one person.
     *
     * @return HasOne<Person, $this>
     */
    public function person(): HasOne
    {
        return $this->hasOne(Person::class);
    }

    /**
     * The member whose invite this account joined with.
     *
     * @return BelongsTo<User, $this>
     */
    public function invitedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'invited_by_user_id');
    }

    public function isConfirmed(): bool
    {
        return $this->email_verified_at !== null;
    }

    /** When an unconfirmed account stops working until its email is confirmed; null once confirmed. */
    public function mustConfirmBy(): ?CarbonInterface
    {
        if ($this->isConfirmed()) {
            return null;
        }

        return $this->invited_by_user_id === null ? $this->created_at : $this->created_at?->copy()->addDays(self::INVITED_DAYS_TO_CONFIRM);
    }

    /** Removed from Backstage by an admin: anonymised, kept so nothing that points at it breaks. */
    public function isRemoved(): bool
    {
        return $this->removed_at !== null;
    }

    /** Whether the account can only confirm its email, change the address or log out (or, once removed, nothing). */
    public function isLockedOut(): bool
    {
        if ($this->isRemoved()) {
            return true;
        }

        $deadline = $this->mustConfirmBy();

        return $deadline !== null && ! $deadline->isFuture();
    }

    /**
     * Accounts that aren't locked out (see isLockedOut): confirmed, or invited and still within
     * their two weeks.
     *
     * @param  Builder<User>  $query
     */
    #[Scope]
    protected function notLockedOut(Builder $query): void
    {
        $query->whereNull('removed_at')->where(fn (Builder $query) => $query
            ->whereNotNull('email_verified_at')
            ->orWhere(fn (Builder $invited) => $invited
                ->whereNotNull('invited_by_user_id')
                ->where('created_at', '>', now()->subDays(self::INVITED_DAYS_TO_CONFIRM))));
    }

    /** The back office at /admin is for admins with a confirmed email. */
    public function canAccessPanel(Panel $panel): bool
    {
        return $this->is_admin && $this->isConfirmed() && ! $this->isRemoved();
    }

    /** Someone who joined with an invite may not have chosen a password yet. */
    public function hasPassword(): bool
    {
        return filled($this->getAuthPassword());
    }

    /** Any member with a confirmed email can invite people, unless an admin switched it off. */
    public function canInvite(): bool
    {
        return $this->isConfirmed() && $this->can_invite;
    }

    public function sendEmailVerificationNotification(): void
    {
        $this->notify(new ConfirmEmail);
    }

    /**
     * @param  string  $token
     */
    public function sendPasswordResetNotification(#[\SensitiveParameter] $token): void
    {
        $this->notify(new ChooseNewPassword($token));
    }

    /** Whether this person wants a group of notices on their phone, falling back to the group's default. */
    public function wantsOnPhone(NoticeGroup $group): bool
    {
        return (bool) ($this->notification_settings[$group->value]['phone'] ?? true);
    }

    /** Turns a group of phone notifications on or off. */
    public function setOnPhone(NoticeGroup $group, bool $isOn): void
    {
        $settings = $this->notification_settings ?? [];
        $settings[$group->value]['phone'] = $isOn;
        $this->forceFill(['notification_settings' => $settings])->save();
    }
}
