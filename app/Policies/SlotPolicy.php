<?php

namespace App\Policies;

use App\Enums\JamStatus;
use App\Models\Person;
use App\Models\Slot;
use App\Models\SlotAsk;
use App\Models\User;
use Illuminate\Auth\Access\Response;

/**
 * Who can put their name in a slot or take it off, or choose who plays it. Needs the slot's set
 * song (with its slots and their parts), asks, set and jam loaded. Refusals use the sheet's words; the SPA may show them.
 */
class SlotPolicy
{
    /**
     * Putting your own name down. With `$swapping`, a clash with your other parts on the song is
     * fine: they come off as you take this one ("Swap to drums").
     */
    public function signUp(User $user, Slot $slot, bool $swapping = false): Response
    {
        $person = $this->personOf($user);
        $set = $slot->setSong->set;
        $jam = $set->jam;

        if (! $slot->isFree()) {
            return Response::deny($slot->person_id === $person?->id ? "Your name's already down." : "Someone's name is already down.");
        }

        if ($person === null) {
            return Response::deny('Only members can sign up.');
        }

        $runsTheSet = app(SetPolicy::class)->runs($person, $set);

        if ($jam === null) {
            // A planned set is between the people on it until it's on a jam (agreed 2026-12-21),
            // unless it's looking for performers (agreed 2026-12-26).
            if (! $set->is_looking_for_performers && ! app(SetPolicy::class)->involves($person, $set)) {
                return Response::deny("This set isn't scheduled yet.");
            }
        } elseif ($jam->status === JamStatus::Finished) {
            return Response::deny('This jam has finished.');
        } elseif (! $runsTheSet && (! $jam->is_taking_names || ! $set->is_taking_names)) {
            // `anyone_can_take` (v1's "free for all", off on most imported sets) isn't checked: v2 has
            // no way to ask to join a set yet, so it would lock members out with no way in
            // (fixed 2026-12-21). It comes back with sign-ups by request.
            return Response::deny('Sign-ups are closed on this set.');
        }

        if ($slot->isHeld() && ! $runsTheSet) {
            return Response::deny('This part is being held for '.$this->askedNames($slot).'.');
        }

        $problem = $slot->partProblemFor($person, "You're", $swapping);

        return $problem === null ? Response::allow() : Response::deny($problem);
    }

    public function takeNameOff(User $user, Slot $slot): Response
    {
        if (app(SetPolicy::class)->isAdminCorrecting($user, $slot->setSong->set)) {
            return $slot->person_id === null ? Response::deny("That's not your name.") : Response::allow();
        }

        $person = $this->personOf($user);

        $runsTheSet = ($person !== null && app(SetPolicy::class)->runs($person, $slot->setSong->set))
            || app(SetPolicy::class)->overrides($user, $slot->setSong->set);

        if ($person === null || $slot->person_id === null || ($slot->person_id !== $person->id && ! $runsTheSet)) {
            return Response::deny("That's not your name.");
        }

        if ($slot->setSong->set->jam?->status === JamStatus::Finished) {
            return Response::deny('This jam has finished.');
        }

        return Response::allow();
    }

    /**
     * Putting someone on this part, asking people to play it, and taking someone off: the people
     * running the set, the jam's host and admins, until the jam finishes. After that, admins, to put the record straight.
     */
    public function manage(User $user, Slot $slot): Response
    {
        $person = $this->personOf($user);
        $set = $slot->setSong->set;

        if (app(SetPolicy::class)->isAdminCorrecting($user, $set)) {
            return Response::allow();
        }

        if (! app(SetPolicy::class)->runs($person, $set) && ! app(SetPolicy::class)->overrides($user, $set)) {
            return Response::deny('Only the people running this set can choose who plays.');
        }

        if ($set->jam?->status === JamStatus::Finished) {
            return Response::deny('This jam has finished.');
        }

        return Response::allow();
    }

    /**
     * "I'm interested" (agreed 2026-12-21): any member, on a part that isn't theirs, while the set
     * could still take names: on a jam with sign-ups open and not yet played, or a planned set they
     * could sign up to. Denials carry the code "closed".
     */
    public function showInterest(User $user, Slot $slot): Response
    {
        $person = $this->personOf($user);
        $set = $slot->setSong->set;
        $jam = $set->jam;

        if ($person === null) {
            return Response::deny('Only members can say they’re interested.', 'closed');
        }

        if ($slot->person_id === $person->id) {
            return Response::deny("You're already on this part.", 'closed');
        }

        if ($jam === null) {
            return $set->is_looking_for_performers || app(SetPolicy::class)->involves($person, $set)
                ? Response::allow()
                : Response::deny("This set isn't scheduled yet.", 'closed');
        }

        if ($jam->status === JamStatus::Finished || $set->isPlayed()) {
            return Response::deny($jam->status === JamStatus::Finished ? 'This jam has finished.' : 'This set has been played.', 'closed');
        }

        if (! $jam->is_taking_names || ! $set->is_taking_names) {
            return Response::deny('Sign-ups are closed on this set.', 'closed');
        }

        return Response::allow();
    }

    /**
     * "Ask Jo for bass": anyone with an account, for a part someone else with an account holds, on
     * a set with sign-ups open that hasn't been played. Denials for a closed or played set carry the
     * code "closed"; the others (a guest's name) are worth showing on the sheet. A clash with the
     * asker's other parts is fine: they come off if the holder says yes.
     */
    public function askToSwap(User $user, Slot $slot): Response
    {
        $person = $this->personOf($user);
        $set = $slot->setSong->set;
        $jam = $set->jam;
        $holder = $slot->person;

        if ($person === null || $holder === null || $holder->id === $person->id) {
            return Response::deny("There's nobody else on this part.", 'closed');
        }

        if ($jam === null || $set->isPlayed()) {
            return Response::deny($jam?->status === JamStatus::Finished ? 'This jam has finished.' : 'This set has been played.', 'closed');
        }

        if (! $jam->is_taking_names || ! $set->is_taking_names) {
            return Response::deny('Sign-ups are closed on this set.', 'closed');
        }

        if ($holder->isAnonymised()) {
            return Response::deny("That person isn't a member any more.");
        }

        if ($holder->isGuest()) {
            $runner = $set->owner?->displayName();

            return Response::deny("{$holder->displayName()} was written in as a guest, so can't be asked.".($runner ? " {$runner} runs this set." : ''));
        }

        $problem = $slot->partProblemFor($person, "You're", swapping: true);

        return $problem === null ? Response::allow() : Response::deny($problem);
    }

    private function askedNames(Slot $slot): string
    {
        return $slot->asks->map(fn (SlotAsk $ask): string => $ask->person->displayName())->join(', ', ' and ');
    }

    private function personOf(User $user): ?Person
    {
        return $user->loadMissing('person')->person;
    }
}
