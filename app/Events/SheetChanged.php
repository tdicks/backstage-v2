<?php

namespace App\Events;

use App\Models\User;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PresenceChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;

/**
 * Something on a jam's sheet changed. Carries no sheet data: whoever has the sheet open fetches it
 * again, so what they see always comes through the same policies as any other read.
 */
class SheetChanged implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets;

    /** `$by`: who made the change, so their own other phones and tabs don't mark it as someone else's. */
    public function __construct(public int $jamId, public User $by) {}

    public function broadcastOn(): PresenceChannel
    {
        return new PresenceChannel('jam.'.$this->jamId);
    }

    public function broadcastAs(): string
    {
        return 'sheet.changed';
    }

    /**
     * @return array{jam_id: int, by: array{id: int, name: string}}
     */
    public function broadcastWith(): array
    {
        return [
            'jam_id' => $this->jamId,
            'by' => ['id' => $this->by->id, 'name' => $this->by->loadMissing('person')->person->name],
        ];
    }
}
