<?php

namespace App\Policies;

use App\Models\Display;
use App\Models\User;
use Illuminate\Auth\Access\Response;

/** Displays are set up by admins, in the back office, and picked for a jam in its settings. */
class DisplayPolicy
{
    public function viewAny(User $user): Response
    {
        return $this->adminsOnly($user);
    }

    public function create(User $user): Response
    {
        return $this->adminsOnly($user);
    }

    public function update(User $user, Display $display): Response
    {
        return $this->adminsOnly($user);
    }

    public function delete(User $user, Display $display): Response
    {
        return $this->adminsOnly($user);
    }

    private function adminsOnly(User $user): Response
    {
        return $user->is_admin ? Response::allow() : Response::deny('Only admins look after displays.');
    }
}
