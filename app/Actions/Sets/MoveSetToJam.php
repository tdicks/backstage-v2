<?php

namespace App\Actions\Sets;

use App\Models\Jam;
use App\Models\Set;
use App\Models\User;
use App\Support\Notices;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

/**
 * Puts a planned set on a jam, at the end of its sheet, or takes it back off to planned (agreed
 * 2026-12-21). Each is the other's Undo. A set going on with songs tells people a new set is up,
 * as the first song on a new set would; taking it off takes it back out of those notices.
 */
class MoveSetToJam
{
    public function __construct(private Notices $notices) {}

    public function putOn(User $user, Set $set, Jam $jam): Set
    {
        Gate::forUser($user)->authorize('putOnJam', [$set->loadMissing('collaborators'), $jam]);

        DB::transaction(function () use ($set, $jam): void {
            $set->forceFill([
                'jam_id' => $jam->id,
                'position' => (int) $jam->sets()->max('position') + 1,
                'running_order' => null,
                'unscheduled_from_jam_id' => null,
                'version' => $set->version + 1,
            ])->save();
        });

        $set->setRelation('jam', $jam);
        // An admin putting it back (Undo) takes their "unscheduled" back out of the owner's notice.
        $this->notices->setChanged($user, $set, "scheduled this set for {$jam->name}", "unscheduled this set from {$jam->name}");
        $first = $set->setSongs()->with('song')->orderBy('position')->first();

        if ($first !== null) {
            $this->notices->setsAdded($set, $first->song, true, $user->person);
        }

        return Set::loadForSheet($set, $user->person);
    }

    public function takeOff(User $user, Set $set): Set
    {
        Gate::forUser($user)->authorize('takeOffJam', $set->loadMissing(['jam', 'collaborators']));

        // Before it leaves: an admin doing it tells the owner (agreed 2026-12-24).
        $this->notices->setChanged($user, $set, "unscheduled this set from {$set->jam->name}", "scheduled this set for {$set->jam->name}");
        $this->notices->setGone($set);
        $set->forceFill(['jam_id' => null, 'unscheduled_from_jam_id' => $set->jam_id, 'position' => 0, 'running_order' => null, 'version' => $set->version + 1])->save();
        $set->setRelation('jam', null);

        return Set::loadForSheet($set, $user->person);
    }
}
