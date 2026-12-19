<?php

namespace App\Notifications\Account;

use App\Models\User;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Support\Facades\URL;

/**
 * "Finish joining Backstage" for someone who joined on their own, or "Confirm your email" for
 * someone who joined with an invite. The link works for a day and logs them in on that device.
 */
class ConfirmEmail extends AccountEmail
{
    public function toMail(User $notifiable): MailMessage
    {
        $url = URL::temporarySignedRoute('email.confirm', now()->addDay(), [
            'user' => $notifiable->id,
            'hash' => sha1($notifiable->getEmailForVerification()),
        ]);

        if ($notifiable->invited_by_user_id === null) {
            return $this->email(
                'Finish joining Backstage',
                $this->hi($notifiable),
                ['Tap below to confirm your email and finish joining Backstage.'],
                'Finish joining',
                $url,
                "The link works for a day. If you didn't try to join Backstage, ignore this and nothing happens.",
            );
        }

        return $this->email(
            'Confirm your email for Backstage',
            $this->hi($notifiable).' welcome to Backstage.',
            ['Tap below to confirm this is your email, so we can send you a new password link if you ever need one.'],
            'Confirm my email',
            $url,
            "The link works for a day. If you didn't join Backstage, ignore this.",
        );
    }
}
