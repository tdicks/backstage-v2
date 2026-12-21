<?php

namespace App\Actions\Sheet;

use App\Exceptions\StaleVersion;
use App\Http\Resources\V1\SlotResource;
use App\Models\Slot;
use App\Models\User;
use App\Support\Notices;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

/**
 * Takes a name off a slot, leaving the part free: your own, or anyone's on a set you run ("Take
 * Jo off").
 */
class TakeNameOff
{
    public function __construct(private Notices $notices) {}

    public function handle(User $user, Slot $slot, int $version): Slot
    {
        Slot::loadForSheet($slot);
        Gate::forUser($user)->authorize('takeNameOff', $slot);
        $previous = $slot->person;

        $updated = DB::transaction(function () use ($slot, $version): int {
            $updated = Slot::query()
                ->whereKey($slot->id)
                ->where('person_id', $slot->person_id)
                ->where('version', $version)
                ->update([
                    'person_id' => null,
                    'version' => DB::raw('version + 1'),
                    'updated_at' => now(),
                ]);

            if ($updated > 0) {
                Slot::dropSwapAsks($slot->id);
            }

            return $updated;
        });

        $slot = $slot->fresh() ?? $slot;
        $slot->unsetRelations();
        $slot = Slot::loadForSheet($slot);

        if ($updated === 0) {
            throw new StaleVersion(new SlotResource($slot), 'This slot changed. Have another look.');
        }

        $this->notices->takenOff($slot, $previous, $user->person);

        if ($previous !== null && $previous->id !== $user->person?->id) {
            $this->notices->setChanged($user, $slot->setSong->set, Notices::whoPlays('took', $previous, $slot), Notices::whoPlays('put', $previous, $slot));
        }

        return $slot;
    }
}
