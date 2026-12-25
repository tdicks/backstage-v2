<?php

namespace App\Actions\Sets;

use App\Enums\JamStatus;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\User;
use App\Support\RunningOrder;
use App\Support\Songbook\StandardSuggestions;
use Illuminate\Support\Facades\Gate;

/**
 * Ticks a song off as played, or unticks it (which is also its Undo). Only ticked songs count as
 * played: a song can be skipped on the night even when its set or jam is over. Ticking one off
 * may make Backstage suggest the song as a standard. While the jam is on, ticks on the set on
 * stage move the song on now (see RunningOrder::nextSongIn), and its turn ends once nothing's left
 * after the furthest tick.
 */
class TickOffSong
{
    public function __construct(private StandardSuggestions $standardSuggestions) {}

    public function handle(User $user, SetSong $setSong, bool $played): SetSong
    {
        Gate::forUser($user)->authorize('tickOff', $setSong->loadMissing(['set.jam', 'set.collaborators'])->set);

        if ($played !== ($setSong->played_at !== null)) {
            $setSong->forceFill(['played_at' => $played ? now() : null])->save();

            if ($played) {
                $this->standardSuggestions->check($setSong->loadMissing('song')->song);
            }

            $this->settleTurn($setSong->set);
        }

        return $setSong;
    }

    /** The set on stage is played once its turn is over, and back on if a tick is taken off. */
    private function settleTurn(Set $set): void
    {
        $jam = $set->jam;

        if ($jam->status !== JamStatus::InSession || $jam->on_stage_set_id !== $set->id || $set->skipped_at !== null) {
            return;
        }

        $isOver = RunningOrder::nextSongIn($set->load('setSongs'), $jam->on_stage_at) === null;

        if ($isOver !== ($set->played_at !== null)) {
            $set->forceFill(['played_at' => $isOver ? now() : null])->save();
        }
    }
}
