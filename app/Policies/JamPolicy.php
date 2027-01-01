<?php

namespace App\Policies;

use App\Enums\JamStatus;
use App\Models\Attendance;
use App\Models\Jam;
use App\Models\Person;
use App\Models\User;
use App\Support\RunningOrder;
use Illuminate\Auth\Access\Response;

class JamPolicy
{
    /** The Jams list (in the app and the back office). */
    public function viewAny(User $user): bool
    {
        return true;
    }

    /** Anyone with an account can see every jam's sheet. */
    public function view(User $user, Jam $jam): bool
    {
        return true;
    }

    /** Admins curate the jams: only they add one. */
    public function create(User $user): Response
    {
        return $user->is_admin ? Response::allow() : Response::deny('Only admins add jams.');
    }

    /** A jam's name, date, time, venue, host and whether sign-ups are open. */
    public function update(User $user, Jam $jam): Response
    {
        return $user->is_admin ? Response::allow() : Response::deny('Only admins change jams.');
    }

    public function delete(User $user, Jam $jam): Response
    {
        return $user->is_admin ? Response::allow() : Response::deny('Only admins delete jams.');
    }

    /** "Are you going?" can be answered until the jam has finished. */
    public function setAttendance(User $user, Jam $jam): Response
    {
        return $jam->status === JamStatus::Finished
            ? Response::deny('This jam has finished.')
            : Response::allow();
    }

    /**
     * Starting the jam ("Start the jam"): the host or an admin, on the day. It never starts by
     * itself (user decision 2026-12-30).
     */
    public function startJam(User $user, Jam $jam): Response
    {
        if (! $this->hosts($user, $jam)) {
            return Response::deny('Only the host or an admin can start the jam.');
        }

        if ($jam->status !== JamStatus::Upcoming) {
            return Response::deny($jam->status === JamStatus::InSession ? 'This jam has already started.' : 'This jam has finished.');
        }

        return RunningOrder::isTheDay($jam) ? Response::allow() : Response::deny("This jam isn't on today.");
    }

    /** Taking back a start (Undo): the host or an admin, while it's in session. */
    public function unstartJam(User $user, Jam $jam): Response
    {
        if (! $this->hosts($user, $jam)) {
            return Response::deny('Only the host or an admin can start the jam.');
        }

        return $jam->status === JamStatus::InSession ? Response::allow() : Response::deny("This jam isn't in session.");
    }

    /** Finishing the jam, which locks the sheet: only the host or an admin, never by itself. */
    public function finishJam(User $user, Jam $jam): Response
    {
        if (! $this->hosts($user, $jam)) {
            return Response::deny('Only the host or an admin can finish the jam.');
        }

        if ($jam->status === JamStatus::Finished) {
            return Response::deny('This jam has finished.');
        }

        return $jam->status === JamStatus::InSession || $jam->starts_on->isBefore(today()) || RunningOrder::isTheDay($jam)
            ? Response::allow()
            : Response::deny("This jam hasn't started yet.");
    }

    /** Opening a finished jam again (Undo, or a mistake): the host or an admin. */
    public function reopenJam(User $user, Jam $jam): Response
    {
        if (! $this->hosts($user, $jam)) {
            return Response::deny('Only the host or an admin can open the jam again.');
        }

        return $jam->status === JamStatus::Finished ? Response::allow() : Response::deny("This jam hasn't finished.");
    }

    /**
     * Next song, Skip and ending a set: the host, admins, and whoever's on stage (running the set
     * that's on or down for a part in it). Needs the jam's sets, helpers and slots loaded.
     */
    public function moveOn(User $user, Jam $jam): Response
    {
        if ($jam->status !== JamStatus::InSession) {
            return Response::deny("This jam isn't in session.");
        }

        return $this->hosts($user, $jam) || RunningOrder::isOnStage($jam, $user->person)
            ? Response::allow()
            : Response::deny('Only the host, admins and whoever is on stage can move the jam on.');
    }

    /**
     * Aiming a set at a time (agreed 2026-12-24): the host or an admin, any time before the jam
     * finishes, so "we'll all be there by 9" can be noted when it's said.
     */
    public function aim(User $user, Jam $jam): Response
    {
        if (! $this->hosts($user, $jam)) {
            return Response::deny('Only the host or an admin can aim a set at a time.');
        }

        return $jam->status === JamStatus::Finished ? Response::deny('This jam has finished.') : Response::allow();
    }

    /**
     * Planning the order (user decision 2027-01-01): moving sets and skipping them, on any jam that
     * hasn't finished, so the host and admins can work it out in advance from the run sheet.
     */
    public function plan(User $user, Jam $jam): Response
    {
        if (! $this->hosts($user, $jam)) {
            return Response::deny('Only the host or an admin can change the running order.');
        }

        return $jam->status === JamStatus::Finished ? Response::deny('This jam has finished.') : Response::allow();
    }

    /**
     * Running the order on the night (putting a set on now, marking one as played): the host or an
     * admin, on the day. Moving and skipping sets is `plan`, any day.
     */
    public function arrange(User $user, Jam $jam): Response
    {
        if (! $this->hosts($user, $jam)) {
            return Response::deny('Only the host or an admin can change the running order.');
        }

        if ($jam->status === JamStatus::Finished) {
            return Response::deny('This jam has finished.');
        }

        return $jam->status === JamStatus::InSession || RunningOrder::isTheDay($jam)
            ? Response::allow()
            : Response::deny('The running order can be changed on the day.');
    }

    /**
     * Checking yourself in ("I'm here"), or someone else in for the host and admins, while check-in
     * is open. Whoever wrote a guest in can also take that back (Undo) or put it right again.
     */
    public function checkIn(User $user, Jam $jam, Person $person): Response
    {
        if ($person->id !== $user->person?->id) {
            if ($this->wroteInGuest($user, $jam, $person) && ! $this->hosts($user, $jam)) {
                return $this->writeInGuest($user, $jam);
            }

            return $this->checkInOthers($user, $jam);
        }

        return RunningOrder::isCheckInOpen($jam) ? Response::allow() : Response::deny('Checking in opens an hour before the jam starts.');
    }

    /**
     * Checking in someone without their phone, or writing in a guest: the host and admins while
     * check-in is open. Admins can also put the record straight afterwards, from the back office.
     */
    public function checkInOthers(User $user, Jam $jam): Response
    {
        if (! $this->hosts($user, $jam)) {
            return Response::deny('Only the host or an admin can check someone else in.');
        }

        if ($user->is_admin && $jam->status === JamStatus::Finished) {
            return Response::allow();
        }

        return RunningOrder::isCheckInOpen($jam) ? Response::allow() : Response::deny('Checking in opens an hour before the jam starts.');
    }

    /**
     * Writing in a guest at the door (agreed 2026-12-27, mock-up https://claude.ai/artifact/A5Dqc3XdBumvL53hK9pYGd):
     * anyone with an account while check-in is open, say for friends new to the jam. Members check
     * themselves in; checking other members in and out stays with the host and admins.
     */
    public function writeInGuest(User $user, Jam $jam): Response
    {
        if ($this->hosts($user, $jam)) {
            return $this->checkInOthers($user, $jam);
        }

        if ($user->person === null) {
            return Response::deny('Only members can write in a guest.');
        }

        return RunningOrder::isCheckInOpen($jam) ? Response::allow() : Response::deny('Checking in opens an hour before the jam starts.');
    }

    private function wroteInGuest(User $user, Jam $jam, Person $person): bool
    {
        return $user->person !== null && $person->isGuest() && Attendance::query()
            ->where('jam_id', $jam->id)
            ->where('person_id', $person->id)
            ->where('written_in_by_person_id', $user->person->id)
            ->exists();
    }

    /** Bringing back a deleted jam: admins, from the back office. */
    public function restore(User $user, Jam $jam): Response
    {
        return $user->is_admin ? Response::allow() : Response::deny('Only admins bring back deleted jams.');
    }

    /** The jam's host or an admin. */
    public function hosts(User $user, Jam $jam): bool
    {
        return $user->is_admin || ($jam->host_person_id !== null && $jam->host_person_id === $user->person?->id);
    }
}
