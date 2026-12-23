<?php

namespace App\Actions\Sets;

use App\Enums\NoticeType;
use App\Models\Person;
use App\Models\Set;
use App\Models\User;
use App\Support\Notices;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

/**
 * Hands a set to someone else to run (agreed 2026-12-23): they become its owner and the person who
 * owned it stays on as a collaborator. Everyone stays on their parts. The new owner is told, and
 * when the jam's host or an admin does it, the old owner too. Undo hands it back, takes back the
 * notice, and says whether the person handing it back was a collaborator before; the person who
 * handed it over can Undo for ten minutes though they no longer own it.
 */
class HandOver
{
    public function __construct(private Notices $notices) {}

    public function handle(User $user, Set $set, Person $person, bool $previousOwnerStays = true, bool $isUndo = false): Set
    {
        $set->loadMissing(['jam', 'collaborators', 'owner']);
        $handedOverBy = 'set:'.$set->id.':handed-over-by';
        // Whoever just handed the set over no longer owns it, but can still Undo for a few minutes.
        $isTakingBack = $isUndo && $person->id === $user->person?->id && Cache::get($handedOverBy) === $user->person->id;

        if (! $isTakingBack) {
            Gate::forUser($user)->authorize('handOver', $set);
        }

        if ($person->isGuest() || $person->isAnonymised()) {
            throw ValidationException::withMessages(['person_id' => 'Only people with an account can run a set.']);
        }

        $previous = $set->owner;

        if ($person->id === $previous->id) {
            return $set;
        }

        if ($isUndo) {
            $this->notices->setChangeUndone($user, $set, "handed this set to {$previous->displayName()}");
            $this->notices->retractRecent(NoticeType::SetHandedOver->value.':set:'.$set->id.':'.$previous->id);
        } else {
            $this->notices->setChanged($user, $set, "handed this set to {$person->displayName()}");
        }

        DB::transaction(function () use ($set, $person, $previous, $previousOwnerStays): void {
            $set->collaborators()->detach($person->id);

            if ($previousOwnerStays) {
                $set->collaborators()->syncWithoutDetaching([$previous->id]);
            }

            $set->forceFill(['owner_person_id' => $person->id, 'version' => $set->version + 1])->save();
        });

        $set->unsetRelation('collaborators');
        $set->unsetRelation('owner');

        if ($isUndo) {
            Cache::forget($handedOverBy);
        } else {
            Cache::put($handedOverBy, $user->person?->id, now()->addMinutes(10));
            $this->notices->tell($person, NoticeType::SetHandedOver, NoticeType::SetHandedOver->value.':set:'.$set->id.':'.$person->id, Notices::aboutSet($set), $user->person);
        }

        return $set;
    }
}
