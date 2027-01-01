<?php

namespace App\Notifications;

use App\Enums\JamStatus;
use App\Models\Jam;
use App\Models\Notice;
use App\Models\Slot;
use App\Models\SlotAsk;
use App\Models\SlotInterest;
use App\Models\SwapAsk;
use App\Models\User;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Notifications\Notification;
use NotificationChannels\WebPush\WebPushChannel;
use NotificationChannels\WebPush\WebPushMessage;

/**
 * A notification on someone's phone (web push), sent through the queue. Tapping it opens `url` in
 * Backstage. An ask's notification waits a minute and is only sent if the ask still stands, so
 * one withdrawn straight away never buzzes anyone. One for a notice waits until the Undo has gone
 * (`UNDO_DELAY_SECONDS`), is only sent if the notice still stands, and says it with the names
 * things have by then, so an Undo or a quick rename never reaches a phone (agreed 2026-12-21).
 */
class PhoneNotice extends Notification implements ShouldQueue
{
    use Queueable;

    /** A little longer than the app's Undo toast stays up. */
    public const int UNDO_DELAY_SECONDS = 10;

    /**
     * @param  array{0: class-string<SwapAsk|SlotAsk>, 1: int}|null  $ask
     * @param  array{0: int, 1: int}|null  $freeFor  [slot id, person id]: a part they're interested in came free
     * @param  array{0: int, 1: int}|null  $onStage  [jam id, set id]: a set they're on went on stage
     */
    public function __construct(
        public string $title,
        public ?string $body,
        public string $url,
        public string $tag,
        public ?array $ask = null,
        public ?int $noticeId = null,
        public ?array $freeFor = null,
        public ?array $onStage = null,
    ) {}

    /** For a notice: waits past the Undo, then sends only if the notice still stands. */
    public static function forNotice(Notice $notice, ?string $body, string $url): self
    {
        return (new self($notice->type->phoneTitle($notice->data), $body, $url, $notice->key, noticeId: $notice->id))->delay(now()->addSeconds(self::UNDO_DELAY_SECONDS));
    }

    /**
     * @return list<class-string>
     */
    public function via(User $notifiable): array
    {
        return [WebPushChannel::class];
    }

    /**
     * Only while the notice it's for still stands, the ask it's about is still waiting on an answer,
     * the part that came free is still free and they're still interested, or the set is still on stage.
     */
    public function shouldSend(User $notifiable, string $channel): bool
    {
        if ($this->noticeId !== null) {
            return Notice::query()->whereKey($this->noticeId)->exists();
        }

        if ($this->onStage !== null) {
            [$jamId, $setId] = $this->onStage;

            return Jam::query()->whereKey($jamId)->where('status', JamStatus::InSession)->where('on_stage_set_id', $setId)->exists();
        }

        if ($this->freeFor !== null) {
            [$slotId, $personId] = $this->freeFor;

            return Slot::query()->whereKey($slotId)->whereNull('person_id')->exists()
                && SlotInterest::query()->where('slot_id', $slotId)->where('person_id', $personId)->exists();
        }

        if ($this->ask === null) {
            return true;
        }

        [$model, $id] = $this->ask;
        $ask = $model::query()->find($id);

        return $ask !== null && ($ask instanceof SlotAsk || $ask->accepted_at === null);
    }

    public function toWebPush(User $notifiable, Notification $notification): WebPushMessage
    {
        $notice = $this->noticeId === null ? null : Notice::query()->find($this->noticeId);
        $title = $notice === null ? $this->title : Notice::withCurrentNames(new Collection([$notice]))->first()->type->phoneTitle($notice->data);

        $message = (new WebPushMessage)
            ->title($title)
            ->icon('/icons/icon-192.png')
            ->badge('/icons/badge-96.png')
            ->tag($this->tag)
            ->data(['url' => $this->url]);

        return $this->body === null ? $message : $message->body($this->body);
    }
}
