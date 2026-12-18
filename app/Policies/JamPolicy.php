<?php

namespace App\Policies;

use App\Enums\JamStatus;
use App\Models\Jam;
use App\Models\User;
use Illuminate\Auth\Access\Response;

class JamPolicy
{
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

    /** A jam's name, date, time, venue, host and whether it's taking names. */
    public function update(User $user, Jam $jam): Response
    {
        return $user->is_admin ? Response::allow() : Response::deny('Only admins change jams.');
    }

    public function delete(User $user, Jam $jam): Response
    {
        return $user->is_admin ? Response::allow() : Response::deny('Only admins delete jams.');
    }

    /** "Are you coming?" can be answered until the jam has finished. */
    public function setAttendance(User $user, Jam $jam): Response
    {
        return $jam->status === JamStatus::Finished
            ? Response::deny('This jam has finished.')
            : Response::allow();
    }
}
