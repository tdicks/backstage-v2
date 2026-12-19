<?php

namespace App\Notifications\Account;

use App\Models\User;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Support\Facades\URL;

/**
 * Sent on demand to a new address from You › Your details. The change only happens when the link
 * is tapped, so a typo can't lock anyone out.
 */
class ConfirmNewEmail extends AccountEmail
{
    public function __construct(public User $user, public string $newEmail) {}

    public function toMail(object $notifiable): MailMessage
    {
        $url = URL::temporarySignedRoute('email.change', now()->addDay(), [
            'user' => $this->user->id,
            'hash' => sha1($this->newEmail),
        ]);

        return $this->email(
            'Confirm your new email for Backstage',
            $this->hi($this->user),
            ["Tap below to start using {$this->newEmail} for Backstage. Until you do, you log in with {$this->user->email}."],
            'Use this email',
            $url,
            "The link works for a day. If you didn't ask for this, ignore it and nothing changes.",
        );
    }
}
