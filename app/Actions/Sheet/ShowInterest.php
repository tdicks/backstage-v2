<?php

namespace App\Actions\Sheet;

use App\Models\Slot;
use App\Models\SlotInterest;
use App\Models\User;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\Gate;

/**
 * "I'm interested" and "Not interested now" on a part. Neither changes who's on the part, so the
 * slot's version stays as it is: someone about to take the part isn't told it changed.
 */
class ShowInterest
{
    public function add(User $user, Slot $slot): Slot
    {
        Slot::loadForSheet($slot);
        Gate::forUser($user)->authorize('showInterest', $slot);

        $interest = ['slot_id' => $slot->id, 'person_id' => $user->person->id];

        try {
            SlotInterest::query()->where($interest)->firstOr(fn (): SlotInterest => SlotInterest::query()->forceCreate($interest));
        } catch (UniqueConstraintViolationException) {
            // A double tap: the first one saved it.
        }

        return $this->fresh($slot);
    }

    public function remove(User $user, Slot $slot): Slot
    {
        if ($user->person !== null) {
            SlotInterest::query()->where('slot_id', $slot->id)->where('person_id', $user->person->id)->delete();
        }

        return $this->fresh(Slot::loadForSheet($slot));
    }

    private function fresh(Slot $slot): Slot
    {
        $slot->unsetRelation('interests');

        return $slot->load('interests.person');
    }
}
