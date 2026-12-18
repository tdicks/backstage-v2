<?php

namespace App\Actions\Venues;

use App\Models\User;
use App\Models\Venue;
use Illuminate\Support\Facades\Gate;

/**
 * Saves a venue for jams to use. Writing a name that's already saved (ignoring case and spacing)
 * reuses that venue, filling in its address if it had none.
 */
class AddVenue
{
    public function handle(User $user, string $name, ?string $address): Venue
    {
        Gate::forUser($user)->authorize('create', Venue::class);

        $name = (string) preg_replace('/\s+/', ' ', trim($name));
        $address = filled($address) ? trim($address) : null;

        $venue = Venue::query()->whereRaw('lower(name) = ?', [mb_strtolower($name)])->first();

        if ($venue === null) {
            return Venue::query()->create(['name' => $name, 'address' => $address]);
        }

        if ($venue->address === null && $address !== null) {
            $venue->update(['address' => $address]);
        }

        return $venue;
    }
}
