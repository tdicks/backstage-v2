<?php

namespace App\Policies;

use App\Models\User;
use App\Models\Venue;
use Illuminate\Auth\Access\Response;

/** Venues are kept by the admins who add jams. */
class VenuePolicy
{
    public function viewAny(User $user): Response
    {
        return $this->adminsOnly($user);
    }

    public function create(User $user): Response
    {
        return $this->adminsOnly($user);
    }

    public function update(User $user, Venue $venue): Response
    {
        return $this->adminsOnly($user);
    }

    public function delete(User $user, Venue $venue): Response
    {
        return $this->adminsOnly($user);
    }

    private function adminsOnly(User $user): Response
    {
        return $user->is_admin ? Response::allow() : Response::deny('Only admins look after venues.');
    }
}
