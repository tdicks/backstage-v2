<?php

namespace App\Actions\Sheet;

use App\Exceptions\StaleVersion;
use App\Http\Resources\V1\SlotResource;
use App\Models\Slot;
use App\Models\User;
use App\Support\Notices;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

/**
 * Puts the person's own name in a free slot. The write is a conditional update on the slot still
 * being free at the version the person saw, so two people tapping at once can't both win: the
 * second gets a 409 naming who got there first.
 */
class SignUp
{
    public function __construct(private Notices $notices) {}

    public function handle(User $user, Slot $slot, int $version): Slot
    {
        Slot::loadForSheet($slot);

        if (! $slot->isFree() || ! $slot->isVersion($version)) {
            throw $this->stale($slot);
        }

        Gate::forUser($user)->authorize('signUp', $slot);

        try {
            $updated = Slot::query()
                ->whereKey($slot->id)
                ->whereNull('person_id')
                ->where('version', $version)
                ->update([
                    'person_id' => $user->person->id,
                    'version' => DB::raw('version + 1'),
                    'updated_at' => now(),
                ]);
        } catch (UniqueConstraintViolationException) {
            $updated = 0;
        }

        $slot = Slot::loadForSheet($slot->fresh() ?? $slot);

        if ($updated === 0) {
            throw $this->stale($slot);
        }

        $this->notices->signedUp($slot, $user->person);

        return $slot;
    }

    private function stale(Slot $slot): StaleVersion
    {
        $message = $slot->person === null
            ? 'This slot changed. Have another look.'
            : "{$slot->person->displayName()} got there first.";

        return new StaleVersion(new SlotResource($slot), $message);
    }
}
