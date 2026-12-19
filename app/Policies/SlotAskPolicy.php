<?php

namespace App\Policies;

use App\Enums\JamStatus;
use App\Models\SlotAsk;
use App\Models\User;
use Illuminate\Auth\Access\Response;

/** Answering an ask. Needs the ask's slot, set song, set and jam loaded. */
class SlotAskPolicy
{
    /** "I'm in" or "Not this time": only the person asked, until the jam finishes. */
    public function answer(User $user, SlotAsk $ask): Response
    {
        if ($ask->person_id !== $user->loadMissing('person')->person?->id) {
            return Response::deny("You weren't asked to play this.");
        }

        if ($ask->slot->setSong->set->jam?->status === JamStatus::Finished) {
            return Response::deny('This jam has finished.');
        }

        return Response::allow();
    }
}
