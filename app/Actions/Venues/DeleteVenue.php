<?php

namespace App\Actions\Venues;

use App\Models\Jam;
use App\Models\User;
use App\Models\Venue;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

/** Deletes a venue no jam uses. One that's in use is merged into another instead. */
class DeleteVenue
{
    public function handle(User $user, Venue $venue): void
    {
        Gate::forUser($user)->authorize('delete', $venue);

        if (Jam::withTrashed()->where('venue_id', $venue->id)->exists()) {
            throw ValidationException::withMessages(['venue' => "{$venue->name} has jams. Merge this venue into another instead."]);
        }

        $venue->delete();
    }
}
