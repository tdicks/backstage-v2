<?php

namespace App\Actions\Jams;

use App\Enums\JamStatus;
use App\Models\Jam;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Gate;

/**
 * Adds a jam once it has a date. The name starts as the weekday ("Friday jam") and the admin adding
 * it hosts until someone else is picked.
 */
class AddJam
{
    /**
     * @param  array{starts_on: string, start_time?: string|null, name?: string|null, venue_id?: int|null, description?: string|null}  $details
     */
    public function handle(User $user, array $details): Jam
    {
        Gate::forUser($user)->authorize('create', Jam::class);

        $startsOn = Carbon::parse($details['starts_on']);

        $jam = new Jam;
        $jam->forceFill([
            'name' => filled($details['name'] ?? null) ? $details['name'] : $startsOn->format('l').' jam',
            'starts_on' => $startsOn->toDateString(),
            'start_time' => $details['start_time'] ?? null,
            'venue_id' => $details['venue_id'] ?? null,
            'description' => $details['description'] ?? null,
            'host_person_id' => $user->person->id,
            'status' => JamStatus::Upcoming,
            'is_taking_names' => true,
        ])->save();

        return $jam;
    }
}
