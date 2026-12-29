<?php

namespace App\Actions\Sets;

use App\Enums\NoticeType;
use App\Models\Person;
use App\Models\Set;
use App\Models\User;
use App\Support\Notices;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

/**
 * A set's helpers act for its owner. The owner adds and removes them; a helper can leave. Helpers
 * are added straight away and told on Home.
 */
class Helpers
{
    public function __construct(private Notices $notices) {}

    /** `$correcting`: an admin in the back office, on any set. */
    public function add(User $user, Set $set, Person $person, bool $correcting = false): Set
    {
        Gate::forUser($user)->authorize($correcting ? 'correct' : 'manageHelpers', $set->loadMissing(['jam', 'collaborators']));

        if ($person->isGuest() || $person->isAnonymised()) {
            throw ValidationException::withMessages(['person_id' => 'Only people with an account can collaborate on a set.']);
        }

        if ($person->id !== $set->owner_person_id && ! $set->collaborators->contains('id', $person->id)) {
            $this->notices->setChanged($user, $set, "added {$person->displayName()} as a collaborator");
            $set->collaborators()->attach($person->id);
            $set->unsetRelation('collaborators');

            if (! $this->notices->retractRecent(NoticeType::HelperRemoved->value.':set:'.$set->id.':'.$person->id)) {
                $this->notices->tell($person, NoticeType::HelperAdded, NoticeType::HelperAdded->value.':set:'.$set->id.':'.$person->id, Notices::aboutSet($set), $user->person);
            }
        }

        return $set;
    }

    public function remove(User $user, Set $set, Person $person, bool $correcting = false): Set
    {
        $set->loadMissing(['jam', 'collaborators']);
        Gate::forUser($user)->authorize($correcting ? 'correct' : ($person->id === $user->person->id ? 'leave' : 'manageHelpers'), $set);

        $detached = $set->collaborators()->detach($person->id);
        $set->unsetRelation('collaborators');

        if ($detached > 0) {
            $this->notices->setChanged($user, $set, "removed {$person->displayName()} as a collaborator", "added {$person->displayName()} as a collaborator");
        }

        if ($detached > 0 && ! $this->notices->retractRecent(NoticeType::HelperAdded->value.':set:'.$set->id.':'.$person->id)) {
            $this->notices->tell($person, NoticeType::HelperRemoved, NoticeType::HelperRemoved->value.':set:'.$set->id.':'.$person->id, Notices::aboutSet($set), $user->person);
        }

        return $set;
    }
}
