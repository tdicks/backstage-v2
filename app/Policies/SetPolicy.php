<?php

namespace App\Policies;

use App\Enums\JamStatus;
use App\Models\Jam;
use App\Models\Person;
use App\Models\Set;
use App\Models\User;
use Illuminate\Auth\Access\Response;

/**
 * Who can start and run sets. A set's helpers act for its owner in everything except renaming
 * the set and choosing its helpers. The jam's host and admins can do everything the owner can on
 * anyone's set until the jam finishes (agreed 2026-12-21): the app asks them to tap Edit first,
 * and the owner gets a notice. Once a jam has finished it's locked, except that admins can
 * put the record straight on any set: start one, rename it, change its songs, parts and names,
 * and tick songs off. Needs the set's jam and helpers loaded.
 */
class SetPolicy
{
    /** Anyone with an account starts a set while the jam's sign-ups are open; admins any time, even after it finishes. */
    public function start(User $user, Jam $jam): Response
    {
        if ($jam->status === JamStatus::Finished) {
            return $user->is_admin ? Response::allow() : Response::deny('This jam has finished.');
        }

        if (! $user->is_admin && ! $jam->is_taking_names) {
            return Response::deny('Sign-ups are closed for this jam.');
        }

        return Response::allow();
    }

    /**
     * A set on a jam is on its sheet for everyone. A planned one (no jam yet) only for whoever runs
     * it and anyone they've put on a part (agreed 2026-12-21), or who said they're interested in one,
     * unless it's looking for performers (agreed 2026-12-26): then everyone. Admins see private planned sets only in the back office.
     */
    public function view(User $user, Set $set): Response
    {
        $person = $user->person;

        return $set->jam_id !== null || $set->is_looking_for_performers || $this->involves($person, $set) || $this->isInterested($person, $set)
            ? Response::allow()
            : Response::denyAsNotFound();
    }

    /**
     * Look for performers, and Stop looking (agreed 2026-12-26): the people running a planned set,
     * or an admin editing it. A set on a jam is on its sheet for everyone already.
     */
    public function lookForPerformers(User $user, Set $set): Response
    {
        if ($set->jam_id !== null) {
            return Response::deny('Everyone can already see sets on a jam.');
        }

        return $this->runs($user->person, $set) || $this->overrides($user, $set)
            ? Response::allow()
            : Response::deny('Only the people running this set can look for performers.');
    }

    /**
     * Who a planned set is between: the people running it, anyone on a part, and anyone asked to
     * play one (agreed 2026-12-21). They see it, and can put their own name on its free parts.
     */
    /** Said "I'm interested" in one of its parts: a planned set stays in view for them after it stops looking. */
    private function isInterested(?Person $person, Set $set): bool
    {
        return $person !== null && $set->setSongs()->whereHas('slots.interests', fn ($interests) => $interests->where('person_id', $person->id))->exists();
    }

    public function involves(?Person $person, Set $set): bool
    {
        if ($person === null) {
            return false;
        }

        return $this->runs($person, $set) || $set->setSongs()
            ->whereHas('slots', fn ($slots) => $slots
                ->where('person_id', $person->id)
                ->orWhereHas('asks', fn ($asks) => $asks->where('person_id', $person->id)))
            ->exists();
    }

    /** Planning a set with no jam yet: anyone with an account. */
    public function plan(User $user): Response
    {
        return $user->person !== null ? Response::allow() : Response::deny('Only members can plan sets.');
    }

    /** Putting a planned set on a jam: whoever runs it, wherever they could start a set. */
    public function putOnJam(User $user, Set $set, Jam $jam): Response
    {
        if ($set->jam_id !== null) {
            return Response::deny('This set is already scheduled.');
        }

        // Undo of unscheduling: back on the jam it just came off, even a finished one, for whoever
        // could take it off (its runners, that jam's host, an admin).
        $isPuttingBack = $set->unscheduled_from_jam_id === $jam->id && ($this->runs($user->person, $set) || app(JamPolicy::class)->hosts($user, $jam));

        if ($isPuttingBack) {
            return Response::allow();
        }

        if (! $this->runs($user->person, $set) && ! $user->is_admin) {
            return Response::deny('Only the people running this set can schedule this set.');
        }

        return $this->start($user, $jam);
    }

    /**
     * Moving a set straight from its jam onto another that's coming up (user decision 2027-01-02:
     * "not on my jam, perhaps yours?"): whoever could take it off (its runners, the jam's host, an
     * admin) and could start a set on the other jam. Undo moves it back, for the host of the jam it
     * came from too. Names on parts go with it.
     */
    public function moveToJam(User $user, Set $set, Jam $to): Response
    {
        if ($set->jam === null) {
            return Response::deny("This set isn't scheduled.");
        }

        if ($set->jam_id === $to->id) {
            return Response::deny("This set is already on {$to->name}.");
        }

        if ($to->status !== JamStatus::Upcoming) {
            return Response::deny('A set can only move to a jam that’s coming up.');
        }

        $isMovingBack = $set->unscheduled_from_jam_id === $to->id && app(JamPolicy::class)->hosts($user, $to);
        $off = $isMovingBack ? $this->isNotStarted($set) : $this->takeOffJam($user, $set);

        if ($off->denied()) {
            return $off;
        }

        return $isMovingBack ? Response::allow() : $this->start($user, $to);
    }

    /**
     * Taking a set off its jam, back to planned: whoever runs it, or the jam's host or an admin
     * (agreed 2026-12-24; the owner is told), until anything on it has been played. After the jam
     * has finished, an unplayed set can still go back to planned, so it can go on another jam.
     */
    public function takeOffJam(User $user, Set $set): Response
    {
        if ($set->jam === null) {
            return Response::deny("This set isn't scheduled.");
        }

        $started = $this->isNotStarted($set);

        if ($started->denied()) {
            return $started;
        }

        $mayMoveIt = $this->runs($user->person, $set)
            || ($set->jam->status === JamStatus::Finished ? app(JamPolicy::class)->hosts($user, $set->jam) : $this->overrides($user, $set));

        return $mayMoveIt ? Response::allow() : Response::deny('Only the people running this set can unschedule this set.');
    }

    /** A set stays on its jam once anything on it has been played or skipped. */
    private function isNotStarted(Set $set): Response
    {
        $isStarted = $set->played_at !== null || $set->setSongs()->where(fn ($songs) => $songs->whereNotNull('played_at')->orWhereNotNull('skipped_at'))->exists();

        return $isStarted ? Response::deny('Songs on this set have been played, so this set stays on the jam.') : Response::allow();
    }

    /**
     * Bringing back a rubbed-out set or song: whoever could rub it out (that's Undo), or an admin
     * from the back office at any time.
     */
    public function restore(User $user, Set $set): Response
    {
        return $user->is_admin ? Response::allow() : $this->manage($user, $set);
    }

    /** Songs, parts, names on the set, opening and closing sign-ups, and rubbing the set out. */
    public function manage(User $user, Set $set): Response
    {
        if ($this->isAdminCorrecting($user, $set)) {
            return Response::allow();
        }

        if (! $this->runs($user->person, $set) && ! $this->overrides($user, $set)) {
            return Response::deny('Only the people running this set can change this set.');
        }

        return $this->finished($set) ?? Response::allow();
    }

    /** Asking members to play a part (they answer): the people running the set, until the jam finishes. */
    public function askToPlay(User $user, Set $set): Response
    {
        if ($set->jam?->status === JamStatus::Finished) {
            return Response::deny('This jam has finished, so put them straight on instead.');
        }

        return $this->runs($user->person, $set) || $this->overrides($user, $set)
            ? Response::allow()
            : Response::deny('Only the people running this set can ask people to play.');
    }

    public function rename(User $user, Set $set): Response
    {
        if ($this->isAdminCorrecting($user, $set)) {
            return Response::allow();
        }

        if ($set->owner_person_id !== $user->person?->id && ! $this->overrides($user, $set)) {
            return Response::deny('Only the person who started this set can rename this set.');
        }

        return $this->finished($set) ?? Response::allow();
    }

    public function manageHelpers(User $user, Set $set): Response
    {
        if ($set->owner_person_id !== $user->person?->id && ! $this->overrides($user, $set)) {
            return Response::deny('Only the person who started this set can choose collaborators.');
        }

        return $this->finished($set) ?? Response::allow();
    }

    /** Handing the set to someone else to run: its owner, or the jam's host or an admin (agreed 2026-12-23). */
    public function handOver(User $user, Set $set): Response
    {
        if ($set->owner_person_id !== $user->person?->id && ! $this->overrides($user, $set)) {
            return Response::deny('Only the person who started this set can hand the set over.');
        }

        return $this->finished($set) ?? Response::allow();
    }

    /**
     * Ticking songs off as played: the people running the set, the jam's host and admins, from the day of the jam
     * or once it's on.
     * Once the jam has finished only the host and admins can, to put the record straight (user
     * decision 2027-01-01: until then admins only).
     */
    public function tickOff(User $user, Set $set): Response
    {
        $jam = $set->jam;

        if ($jam === null) {
            return Response::deny("This set isn't scheduled yet.");
        }

        if (! app(JamPolicy::class)->hosts($user, $jam) && ! $this->runs($user->person, $set)) {
            return Response::deny('Only the people running this set can tick songs off.');
        }

        // A jam that's on can be ticked whatever its date, as it can be finished (e.g. one put on early).
        if ($jam->status === JamStatus::Upcoming && $jam->starts_on->isAfter(today())) {
            return Response::deny("This jam hasn't started yet.");
        }

        if ($jam->status === JamStatus::Finished && ! app(JamPolicy::class)->hosts($user, $jam)) {
            return Response::deny('This jam has finished.');
        }

        return Response::allow();
    }

    /**
     * Not played after all: the set and every song on it go back to not played. The jam's host and
     * admins, whenever the set is on a jam, finished jams included (user decision 2027-01-01: until
     * then only admins after the night, and the host only on the day).
     */
    public function resetPlayed(User $user, Set $set): Response
    {
        $jam = $set->jam;

        if ($jam === null) {
            return Response::deny("This set isn't scheduled yet.");
        }

        return app(JamPolicy::class)->hosts($user, $jam)
            ? Response::allow()
            : Response::deny('Only the host or an admin can mark a set as not played.');
    }

    /** A helper can stop helping. */
    public function leave(User $user, Set $set): Response
    {
        return $set->collaborators->contains('id', $user->person?->id)
            ? Response::allow()
            : Response::deny("You're not a collaborator on this set.");
    }

    /**
     * The back office: an admin changing any set at any time, on purpose, to correct or override
     * what the sheet's rules allow (agreed 2026-12-20). In the app admins follow the same rules as
     * everyone else.
     */
    public function correct(User $user, ?Set $set = null): Response
    {
        return $user->is_admin ? Response::allow() : Response::deny('Only admins can change sets in the back office.');
    }

    /** The set's owner or one of its helpers. */
    public function runs(?Person $person, Set $set): bool
    {
        return $person !== null
            && ($set->owner_person_id === $person->id || $set->collaborators->contains('id', $person->id));
    }

    /**
     * The jam's host or an admin acting on a set they don't run, before the jam finishes: they can
     * do everything its owner can, and the owner is told what changed. On a planned set (no jam),
     * an admin who can see it, because they're on it or asked to play (agreed 2026-12-26). Planned
     * sets they aren't on stay private, even to admins.
     */
    public function overrides(User $user, Set $set): bool
    {
        $jam = $set->jam;

        if ($set->jam_id === null) {
            return $user->is_admin && ! $this->runs($user->person, $set) && $this->involves($user->person, $set);
        }

        return $jam !== null
            && $jam->status !== JamStatus::Finished
            && $set->owner_person_id !== $user->person?->id
            && ! $this->runs($user->person, $set)
            && app(JamPolicy::class)->hosts($user, $jam);
    }

    /**
     * Featuring a set on a jam (agreed 2026-12-21): the jam's host and admins, until the jam
     * finishes. Planned sets can't be featured: featuring belongs to a jam.
     */
    /** Aiming the set at a time: the jam's host or an admin, until the jam finishes (agreed 2026-12-24). */
    public function aim(User $user, Set $set): Response
    {
        return $set->jam === null ? Response::deny('Schedule this set for a jam first.') : app(JamPolicy::class)->aim($user, $set->jam);
    }

    public function feature(User $user, Set $set): Response
    {
        if ($set->jam === null) {
            return Response::deny('Schedule this set for a jam first.');
        }

        if (! app(JamPolicy::class)->hosts($user, $set->jam)) {
            return Response::deny("Only the jam's host can feature a set.");
        }

        return $this->finished($set) ?? Response::allow();
    }

    /** Who's editing someone else's set, for the Edit button: "admin", "host", or nobody. */
    public function editsAs(User $user, Set $set): ?string
    {
        if (! $this->overrides($user, $set)) {
            return null;
        }

        return $set->jam?->host_person_id !== null && $set->jam->host_person_id === $user->person?->id ? 'host' : 'admin';
    }

    /** An admin changing a set at a finished jam, to put the record straight. */
    public function isAdminCorrecting(User $user, Set $set): bool
    {
        return $user->is_admin && $set->jam?->status === JamStatus::Finished;
    }

    private function finished(Set $set): ?Response
    {
        return $set->jam?->status === JamStatus::Finished ? Response::deny('This jam has finished.') : null;
    }
}
