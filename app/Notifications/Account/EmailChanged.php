<?php

namespace App\Notifications\Account;

use Illuminate\Notifications\Messages\MailMessage;

/** Tells the old address that the account now uses a new one. Sent on demand to the old address. */
class EmailChanged extends AccountEmail
{
    public function __construct(public string $name, public string $newEmail) {}

    public function toMail(object $notifiable): MailMessage
    {
        return $this->email(
            'Your Backstage email was changed',
            $this->hi((object) ['name' => $this->name]),
            ["Your Backstage account now uses {$this->newEmail}. You'll log in with that from now on."],
            null,
            null,
            "If you didn't change it, reply to this email and an admin will help you get back in.",
        );
    }
}
