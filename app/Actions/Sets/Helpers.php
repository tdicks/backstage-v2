<?php

namespace App\Actions\Sets;

use App\Models\Person;
use App\Models\Set;
use App\Models\User;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

/**
 * A set's helpers act for its owner. The owner adds and removes them; a helper can leave. Helpers
 * are added straight away (telling them arrives with notifications).
 */
class Helpers
{
    public function add(User $user, Set $set, Person $person): Set
    {
        Gate::forUser($user)->authorize('manageHelpers', $set->loadMissing(['jam', 'collaborators']));

        if ($person->isGuest() || $person->isAnonymised()) {
            throw ValidationException::withMessages(['person_id' => 'Only people with an account can help run a set.']);
        }

        if ($person->id !== $set->owner_person_id) {
            $set->collaborators()->syncWithoutDetaching([$person->id]);
        }

        return $set;
    }

    public function remove(User $user, Set $set, Person $person): Set
    {
        $set->loadMissing(['jam', 'collaborators']);
        Gate::forUser($user)->authorize($person->id === $user->person->id ? 'leave' : 'manageHelpers', $set);

        $set->collaborators()->detach($person->id);

        return $set;
    }
}
