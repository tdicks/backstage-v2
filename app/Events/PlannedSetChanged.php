<?php

namespace App\Events;

use App\Models\User;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PresenceChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;

/**
 * Something on a planned set (one with no jam) changed, for whoever has its page open: the same
 * `sheet.changed` as a jam's sheet, on the set's own channel. Carries no set data, as SheetChanged.
 */
class PlannedSetChanged implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets;

    /** `$by`: who made the change, so their own other phones and tabs don't mark it as someone else's. */
    public function __construct(public int $setId, public User $by) {}

    public function broadcastOn(): PresenceChannel
    {
        return new PresenceChannel('set.'.$this->setId);
    }

    public function broadcastAs(): string
    {
        return 'sheet.changed';
    }

    /**
     * @return array{set_id: int, by: array{id: int, name: string}}
     */
    public function broadcastWith(): array
    {
        return [
            'set_id' => $this->setId,
            'by' => ['id' => $this->by->id, 'name' => $this->by->loadMissing('person')->person->name],
        ];
    }
}
