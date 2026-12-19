<?php

namespace App\Policies;

use App\Enums\JamStatus;
use App\Models\Part;
use App\Models\Person;
use App\Models\Slot;
use App\Models\User;
use Illuminate\Auth\Access\Response;

/**
 * Who can put their name in a slot or take it off. Needs the slot's set song (with its slots and
 * their parts), set and jam loaded. Refusals use the sheet's words; the SPA may show them.
 */
class SlotPolicy
{
    public function signUp(User $user, Slot $slot): Response
    {
        $person = $this->personOf($user);
        $set = $slot->setSong->set;
        $jam = $set->jam;

        if (! $slot->isFree()) {
            return Response::deny($slot->person_id === $person?->id ? "Your name's already down." : "Someone's name is already down.");
        }

        if ($person === null || $jam === null) {
            return Response::deny("This set isn't on a jam yet.");
        }

        if ($jam->status === JamStatus::Finished) {
            return Response::deny('This jam has finished.');
        }

        $runsTheSet = app(SetPolicy::class)->runs($person, $set);

        if (! $runsTheSet && (! $jam->is_taking_names || ! $set->is_taking_names || ! $set->anyone_can_take)) {
            return Response::deny('Sign-ups are closed on this set.');
        }

        $yourParts = $slot->setSong->slots->where('person_id', $person->id)->pluck('part');

        if ($yourParts->contains('id', $slot->part_id)) {
            return Response::deny("You're already down for {$slot->part->name} on this song.");
        }

        $clash = $yourParts->first(fn (Part $part): bool => in_array($slot->part_id, Part::conflictMap()[$part->id] ?? [], true));

        if ($clash !== null) {
            return Response::deny("You're on {$clash->name} for this song, which doesn't go with {$slot->part->name}.");
        }

        return Response::allow();
    }

    public function takeNameOff(User $user, Slot $slot): Response
    {
        $person = $this->personOf($user);

        if ($person === null || $slot->person_id !== $person->id) {
            return Response::deny("That's not your name.");
        }

        if ($slot->setSong->set->jam?->status === JamStatus::Finished) {
            return Response::deny('This jam has finished.');
        }

        return Response::allow();
    }

    private function personOf(User $user): ?Person
    {
        return $user->loadMissing('person')->person;
    }
}
