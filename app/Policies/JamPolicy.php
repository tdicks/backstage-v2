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

    /** "Are you coming?" can be answered until the jam has finished. */
    public function setAttendance(User $user, Jam $jam): Response
    {
        return $jam->status === JamStatus::Finished
            ? Response::deny('This jam has finished.')
            : Response::allow();
    }
}
