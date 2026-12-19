<?php

namespace App\Actions\Sets;

use App\Models\SetSong;
use App\Models\User;
use Illuminate\Support\Facades\Gate;

/** Rubs a song off a set, names and all. Undo brings it back as it was. */
class RubOutSong
{
    public function handle(User $user, SetSong $setSong): void
    {
        Gate::forUser($user)->authorize('manage', $setSong->loadMissing(['set.jam', 'set.collaborators'])->set);

        $setSong->delete();
    }

    public function undo(User $user, SetSong $setSong): void
    {
        Gate::forUser($user)->authorize('manage', $setSong->loadMissing(['set.jam', 'set.collaborators'])->set);

        $setSong->restore();
    }
}
