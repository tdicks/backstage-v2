<?php

namespace App\Actions\Sets;

use App\Models\SetSong;
use App\Models\User;
use Illuminate\Support\Facades\Gate;

/**
 * Ticks a song off as played, or unticks it (which is also its Undo). Only ticked songs count as
 * played: a song can be skipped on the night even when its set or jam is over. While the jam is on, ticks on the set on
 * stage move the song on now (see RunningOrder::nextSongIn). The set stays on stage until the host
 * says it's finished (agreed 2026-12-25).
 */
class TickOffSong
{
    /** `$correcting`: an admin in the back office, on a set on any jam, before or after the night. */
    public function handle(User $user, SetSong $setSong, bool $played, bool $correcting = false): SetSong
    {
        Gate::forUser($user)->authorize($correcting ? 'correct' : 'tickOff', $setSong->loadMissing(['set.jam', 'set.collaborators'])->set);

        if ($played !== ($setSong->played_at !== null)) {
            $setSong->forceFill(['played_at' => $played ? now() : null])->save();
        }

        return $setSong;
    }
}
