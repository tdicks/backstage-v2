<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use App\Enums\NoticeGroup;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use NotificationChannels\WebPush\HasPushSubscriptions;

#[Fillable(['name', 'email', 'password'])]
#[Hidden(['password', 'remember_token'])]
class User extends Authenticatable
{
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
            'password' => 'hashed',
            'is_admin' => 'boolean',
            'notification_settings' => 'array',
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

    /** Whether this person wants a group of notices on their phone, falling back to the group's default. */
    public function wantsOnPhone(NoticeGroup $group): bool
    {
        return (bool) ($this->notification_settings[$group->value]['phone'] ?? $group->onPhoneByDefault());
    }

    /** Turns a group of phone notifications on or off. */
    public function setOnPhone(NoticeGroup $group, bool $isOn): void
    {
        $settings = $this->notification_settings ?? [];
        $settings[$group->value]['phone'] = $isOn;
        $this->forceFill(['notification_settings' => $settings])->save();
    }
}
