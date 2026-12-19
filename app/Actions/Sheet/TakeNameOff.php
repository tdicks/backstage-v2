<?php

namespace App\Actions\Sheet;

use App\Exceptions\StaleVersion;
use App\Http\Resources\V1\SlotResource;
use App\Models\Slot;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

/**
 * Takes a name off a slot, leaving the part free: your own, or anyone's on a set you run ("Take
 * Jo off").
 */
class TakeNameOff
{
    public function handle(User $user, Slot $slot, int $version): Slot
    {
        Slot::loadForSheet($slot);
        Gate::forUser($user)->authorize('takeNameOff', $slot);

        $updated = Slot::query()
            ->whereKey($slot->id)
            ->where('person_id', $slot->person_id)
            ->where('version', $version)
            ->update([
                'person_id' => null,
                'version' => DB::raw('version + 1'),
                'updated_at' => now(),
            ]);

        $slot = $slot->fresh() ?? $slot;
        $slot->unsetRelations();
        $slot = Slot::loadForSheet($slot);

        if ($updated === 0) {
            throw new StaleVersion(new SlotResource($slot), 'This slot changed. Have another look.');
        }

        return $slot;
    }
}
