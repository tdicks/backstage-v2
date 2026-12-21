<?php

namespace App\Actions\Sets;

use App\Models\Jam;
use App\Models\Person;
use App\Models\Set;
use App\Models\User;
use Illuminate\Support\Facades\Gate;

/**
 * Starts a set at the end of a jam's running order, with the name written before it was started
 * or else named after the person ("Sam's set"). In the
 * back office an admin can start one for someone else (`$runBy`), at any time.
 */
class StartSet
{
    public function handle(User $user, Jam $jam, ?Person $runBy = null, ?string $name = null): Set
    {
        Gate::forUser($user)->authorize(...($runBy === null ? ['start', [Set::class, $jam]] : ['correct', Set::class]));

        $person = $runBy ?? $user->person;
        $set = new Set;
        $set->forceFill([
            'jam_id' => $jam->id,
            'owner_person_id' => $person->id,
            'name' => $name ?? $person->displayName()."'s set",
            'position' => (int) $jam->sets()->max('position') + 1,
            'is_taking_names' => true,
            'anyone_can_take' => true,
            'takes_song_asks' => true,
        ])->save();

        return $set;
    }

    /** A planned set: no jam yet, seen only by the people on it until it goes on one. */
    public function plan(User $user, ?string $name = null): Set
    {
        Gate::forUser($user)->authorize('plan', Set::class);

        $set = new Set;
        $set->forceFill([
            'jam_id' => null,
            'owner_person_id' => $user->person->id,
            'name' => $name ?? $user->person->displayName()."'s set",
            'position' => 0,
            'is_taking_names' => true,
            'anyone_can_take' => true,
            'takes_song_asks' => true,
        ])->save();

        return $set;
    }
}
