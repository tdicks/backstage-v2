<?php

namespace App\Notifications\Account;

use App\Models\User;
use Illuminate\Notifications\Messages\MailMessage;

/**
 * "Email me a link to log in": opens the app's "Choose a password" page, which logs in. Works once,
 * for an hour. Also how someone who joined without a password gets back in.
 */
class ChooseNewPassword extends AccountEmail
{
    public function __construct(#[\SensitiveParameter] public string $token) {}

    public function toMail(User $notifiable): MailMessage
    {
        $url = url('/reset-password').'?'.http_build_query(['token' => $this->token, 'email' => $notifiable->email]);

        return $this->email(
            'Log in to Backstage',
            $this->hi($notifiable),
            ["Tap below to log in. You'll choose a password on the way, so you can log in with it next time."],
            'Log in',
            $url,
            "The link works once, for an hour. If you didn't ask for it, ignore this and nothing changes.",
        );
    }
}
