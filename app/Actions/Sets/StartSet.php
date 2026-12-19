<?php

namespace App\Actions\Sets;

use App\Models\Jam;
use App\Models\Set;
use App\Models\User;
use Illuminate\Support\Facades\Gate;

/** Starts a set at the end of a jam's running order, named after the person ("Sam's set"). */
class StartSet
{
    public function handle(User $user, Jam $jam): Set
    {
        Gate::forUser($user)->authorize('start', [Set::class, $jam]);

        $person = $user->person;
        $set = new Set;
        $set->forceFill([
            'jam_id' => $jam->id,
            'owner_person_id' => $person->id,
            'name' => $person->displayName()."'s set",
            'position' => (int) $jam->sets()->max('position') + 1,
            'is_taking_names' => true,
            'anyone_can_take' => true,
            'takes_song_asks' => true,
        ])->save();

        return $set;
    }
}
