<?php

namespace App\Actions\Sets;

use App\Models\SetSong;
use App\Models\User;
use Illuminate\Support\Facades\Gate;

/**
 * Ticks a song off as played, or unticks it (which is also its Undo). Only ticked songs count as
 * played: a song can be skipped on the night even when its set or jam is over.
 */
class TickOffSong
{
    public function handle(User $user, SetSong $setSong, bool $played): SetSong
    {
        Gate::forUser($user)->authorize('tickOff', $setSong->loadMissing(['set.jam', 'set.collaborators'])->set);

        if ($played !== ($setSong->played_at !== null)) {
            $setSong->forceFill(['played_at' => $played ? now() : null])->save();
        }

        return $setSong;
    }
}
