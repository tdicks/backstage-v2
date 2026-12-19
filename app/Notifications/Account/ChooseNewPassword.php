<?php

namespace App\Notifications\Account;

use App\Models\User;
use Illuminate\Notifications\Messages\MailMessage;

/** The forgotten-password link. It opens the app's "Choose a new password" page and works once, for an hour. */
class ChooseNewPassword extends AccountEmail
{
    public function __construct(#[\SensitiveParameter] public string $token) {}

    public function toMail(User $notifiable): MailMessage
    {
        $url = url('/reset-password').'?'.http_build_query(['token' => $this->token, 'email' => $notifiable->email]);

        return $this->email(
            'Choose a new Backstage password',
            $this->hi($notifiable),
            ['Someone asked to reset the password for your Backstage account. If it was you, choose a new one here:'],
            'Choose a new password',
            $url,
            "The link works for an hour. If you didn't ask, ignore this and your password stays as it is.",
        );
    }
}
