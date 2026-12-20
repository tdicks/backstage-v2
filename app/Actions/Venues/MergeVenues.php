<?php

namespace App\Actions\Venues;

use App\Models\Jam;
use App\Models\User;
use App\Models\Venue;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

/** Merges duplicate venues: every jam at the others moves to the one kept, and the others go. */
class MergeVenues
{
    /**
     * @param  Collection<int, Venue>  $venues  may include the one kept
     */
    public function handle(User $user, Venue $kept, Collection $venues): Venue
    {
        Gate::forUser($user)->authorize('update', $kept);
        $others = $venues->reject(fn (Venue $venue): bool => $venue->is($kept));
        $others->each(fn (Venue $venue) => Gate::forUser($user)->authorize('delete', $venue));

        DB::transaction(function () use ($kept, $others): void {
            Jam::withTrashed()->whereIn('venue_id', $others->pluck('id')->all())->update(['venue_id' => $kept->id]);

            if ($kept->address === null) {
                $kept->update(['address' => $others->pluck('address')->filter()->first()]);
            }

            $others->each->delete();
        });

        return $kept;
    }
}
