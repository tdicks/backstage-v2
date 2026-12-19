<?php

namespace App\Policies;

use App\Models\Person;
use App\Models\SwapAsk;
use App\Models\User;
use Illuminate\Auth\Access\Response;

/** Answering and withdrawing asks for a part. Needs the ask's slot, set song, set and jam loaded. */
class SwapAskPolicy
{
    /** "Let Sam have it" or "Keep it": only the person asked, until the set's played. */
    public function answer(User $user, SwapAsk $ask): Response
    {
        if ($ask->holder_person_id !== $this->personOf($user)?->id) {
            return Response::deny("You weren't asked for this.");
        }

        return $this->beforePlayed($ask);
    }

    /** "Stop asking": only the person who asked. */
    public function withdraw(User $user, SwapAsk $ask): Response
    {
        if ($ask->person_id !== $this->personOf($user)?->id) {
            return Response::deny("That's not your ask.");
        }

        return $this->beforePlayed($ask);
    }

    /** Undo for "Stop asking" (the asker) or "Keep it" (the person asked). */
    public function restore(User $user, SwapAsk $ask): Response
    {
        $person = $this->personOf($user);

        if ($person === null || ($ask->person_id !== $person->id && $ask->holder_person_id !== $person->id)) {
            return Response::deny("That's not your ask.");
        }

        return $this->beforePlayed($ask);
    }

    private function beforePlayed(SwapAsk $ask): Response
    {
        return $ask->slot->setSong->set->isPlayed() ? Response::deny('This set has been played.') : Response::allow();
    }

    private function personOf(User $user): ?Person
    {
        return $user->loadMissing('person')->person;
    }
}
