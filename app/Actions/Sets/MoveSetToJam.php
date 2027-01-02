<?php

namespace App\Actions\Sets;

use App\Enums\NoticeType;
use App\Models\Jam;
use App\Models\Set;
use App\Models\Slot;
use App\Models\SlotInterest;
use App\Models\User;
use App\Policies\JamPolicy;
use App\Policies\SetPolicy;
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

    /** `$correcting`: an admin in the back office, onto any jam. */
    public function putOn(User $user, Set $set, Jam $jam, bool $correcting = false): Set
    {
        Gate::forUser($user)->authorize(...($correcting ? ['correct', $set] : ['putOnJam', [$set->loadMissing('collaborators'), $jam]]));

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
        $this->notices->setChanged($user, $set, "scheduled this set for {$jam->name}", "unscheduled this set from {$jam->name}", $this->as($user, $set, $jam));
        $first = $set->setSongs()->with('song')->orderBy('position')->first();

        if ($first !== null) {
            $this->notices->setsAdded($set, $first->song, true, $user->person);
        }

        return Set::loadForSheet($set, $user->person);
    }

    /**
     * Straight from its jam onto another that's coming up, at the end of its sheet (user decision
     * 2027-01-02). Names on parts go with it. The owner, the other jam's host and everyone on a
     * part are told; moving it straight back (Undo) takes those notices back instead.
     */
    public function move(User $user, Set $set, Jam $to): Set
    {
        $from = $set->loadMissing(['jam', 'collaborators'])->jam;
        Gate::forUser($user)->authorize('moveToJam', [$set, $to]);
        $key = fn (NoticeType $type): string => "{$type->value}:set:{$set->id}";
        $isUndo = false;

        if ($set->unscheduled_from_jam_id === $to->id) {
            $tookBackParts = $this->notices->retractRecent($key(NoticeType::SetMovedJam));
            $tookBackHost = $this->notices->retractRecent($key(NoticeType::SetMovedHere));
            $isUndo = $tookBackParts || $tookBackHost;
        }

        $as = $this->as($user, $set, $from);

        $this->notices->setGone($set);
        SlotInterest::clearSet($set->id);

        DB::transaction(function () use ($set, $from, $to): void {
            $set->forceFill([
                'jam_id' => $to->id,
                'unscheduled_from_jam_id' => $from->id,
                'position' => (int) $to->sets()->max('position') + 1,
                'running_order' => null,
                'aimed_at' => null,
                'version' => $set->version + 1,
            ])->save();
        });

        $set->setRelation('jam', $to);
        $this->notices->setChanged($user, $set, "moved this set from {$from->name} to {$to->name}", "moved this set from {$to->name} to {$from->name}", $as);

        if (! $isUndo) {
            $about = ['set' => $set->name, 'set_id' => $set->id, 'from' => $from->name, 'jam' => $to->name, 'jam_id' => $to->id];
            $slots = Slot::query()->whereHas('setSong', fn ($songs) => $songs->where('set_id', $set->id))->whereNotNull('person_id')->get();
            $this->notices->rubbedOut($slots, NoticeType::SetMovedJam, $key(NoticeType::SetMovedJam), $about, $user->person);

            if ($to->host_person_id !== null && ! app(SetPolicy::class)->runs($to->host, $set)) {
                $this->notices->tell($to->host, NoticeType::SetMovedHere, $key(NoticeType::SetMovedHere), $about, $user->person);
            }
        }

        return Set::loadForSheet($set, $user->person);
    }

    public function takeOff(User $user, Set $set, bool $correcting = false): Set
    {
        Gate::forUser($user)->authorize($correcting ? 'correct' : 'takeOffJam', $set->loadMissing(['jam', 'collaborators']));

        // Before it leaves: the host or an admin doing it tells the owner (agreed 2026-12-24), after
        // the jam has finished too.
        $this->notices->setChanged($user, $set, "unscheduled this set from {$set->jam->name}", "scheduled this set for {$set->jam->name}", $this->as($user, $set, $set->jam));
        $this->notices->setGone($set);
        // Interest was for that song at that jam (agreed 2026-12-21).
        SlotInterest::clearSet($set->id);
        $set->forceFill(['jam_id' => null, 'unscheduled_from_jam_id' => $set->jam_id, 'position' => 0, 'running_order' => null, 'version' => $set->version + 1])->save();
        $set->setRelation('jam', null);

        return Set::loadForSheet($set, $user->person);
    }

    /** "host" or "admin" when they move someone else's set, else null (nobody to tell). */
    private function as(User $user, Set $set, Jam $jam): ?string
    {
        if (app(SetPolicy::class)->runs($user->person, $set->loadMissing('collaborators')) || ! app(JamPolicy::class)->hosts($user, $jam)) {
            return null;
        }

        return $jam->host_person_id !== null && $jam->host_person_id === $user->person?->id ? 'host' : 'admin';
    }
}
