<?php

namespace App\Notifications\Account;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/**
 * A short, plain account email with the steel blue strip: a greeting, a few lines, one button and
 * a fine-print line. Sent through the queue.
 */
abstract class AccountEmail extends Notification implements ShouldQueue
{
    use Queueable;

    /**
     * @return list<string>
     */
    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    /**
     * @param  list<string>  $lines
     */
    protected function email(string $subject, string $greeting, array $lines, ?string $button, ?string $url, string $fine): MailMessage
    {
        return (new MailMessage)
            ->subject($subject)
            ->view(['html' => 'emails.account', 'text' => 'emails.account-text'], [
                'greeting' => $greeting,
                'lines' => $lines,
                'button' => $button,
                'url' => $url,
                'fine' => $fine,
            ]);
    }

    /** "Hi Sam," from the account's name. */
    protected function hi(object $notifiable): string
    {
        $name = trim((string) ($notifiable->name ?? ''));

        return $name === '' ? 'Hi,' : 'Hi '.(explode(' ', $name)[0]).',';
    }
}
