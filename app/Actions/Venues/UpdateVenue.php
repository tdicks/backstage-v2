<?php

namespace App\Actions\Venues;

use App\Models\User;
use App\Models\Venue;
use Illuminate\Support\Facades\Gate;

/** Fixes a venue's name, address or last orders, which fixes it on every jam there. */
class UpdateVenue
{
    /**
     * @param  array{name?: string, address?: string|null, last_orders_at?: string|null}  $changes
     */
    public function handle(User $user, Venue $venue, array $changes): Venue
    {
        Gate::forUser($user)->authorize('update', $venue);

        $venue->update($changes);

        return $venue;
    }
}
