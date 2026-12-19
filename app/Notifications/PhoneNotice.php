<?php

namespace App\Notifications;

use App\Models\SlotAsk;
use App\Models\SwapAsk;
use App\Models\User;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Notification;
use NotificationChannels\WebPush\WebPushChannel;
use NotificationChannels\WebPush\WebPushMessage;

/**
 * A notification on someone's phone (web push), sent through the queue. Tapping it opens `url` in
 * Backstage. An ask's notification waits a minute and is only sent if the ask still stands, so
 * one withdrawn straight away never buzzes anyone.
 */
class PhoneNotice extends Notification implements ShouldQueue
{
    use Queueable;

    /**
     * @param  array{0: class-string<SwapAsk|SlotAsk>, 1: int}|null  $ask
     */
    public function __construct(
        public string $title,
        public ?string $body,
        public string $url,
        public string $tag,
        public ?array $ask = null,
    ) {}

    /**
     * @return list<class-string>
     */
    public function via(User $notifiable): array
    {
        return [WebPushChannel::class];
    }

    /** Only while the ask it's about is still waiting on an answer. */
    public function shouldSend(User $notifiable, string $channel): bool
    {
        if ($this->ask === null) {
            return true;
        }

        [$model, $id] = $this->ask;
        $ask = $model::query()->find($id);

        return $ask !== null && ($ask instanceof SlotAsk || $ask->accepted_at === null);
    }

    public function toWebPush(User $notifiable, Notification $notification): WebPushMessage
    {
        $message = (new WebPushMessage)
            ->title($this->title)
            ->icon('/icons/icon-192.png')
            ->badge('/icons/badge-96.png')
            ->tag($this->tag)
            ->data(['url' => $this->url]);

        return $this->body === null ? $message : $message->body($this->body);
    }
}
