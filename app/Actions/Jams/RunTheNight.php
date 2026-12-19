<?php

namespace App\Actions\Jams;

use App\Enums\JamStatus;
use App\Exceptions\StaleVersion;
use App\Http\Resources\V1\JamSheetResource;
use App\Models\Jam;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\User;
use App\Support\RunningOrder;
use App\Support\Songbook\StandardSuggestions;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

/**
 * Running the night from the sheet: starting and finishing the jam, Next song, Skip and ending a
 * set early, and the running order. The song on now is never stored (see RunningOrder), so every
 * Undo is just the opposite change. Nothing here sends a notice.
 */
class RunTheNight
{
    public function __construct(private StandardSuggestions $standardSuggestions) {}

    public function start(User $user, Jam $jam): Jam
    {
        Gate::forUser($user)->authorize('startJam', $jam);

        return $this->goLive($jam);
    }

    /** The jam goes live: by itself at its start time, or when the host starts it. */
    public function goLive(Jam $jam): Jam
    {
        $jam->forceFill(['status' => JamStatus::InSession])->save();

        return $jam;
    }

    public function unstart(User $user, Jam $jam): Jam
    {
        Gate::forUser($user)->authorize('unstartJam', $jam);
        $jam->forceFill(['status' => JamStatus::Upcoming])->save();

        return $jam;
    }

    public function finish(User $user, Jam $jam): Jam
    {
        Gate::forUser($user)->authorize('finishJam', $jam);
        $jam->forceFill(['status' => JamStatus::Finished, 'is_taking_names' => false])->save();

        return $jam;
    }

    public function reopen(User $user, Jam $jam): Jam
    {
        Gate::forUser($user)->authorize('reopenJam', $jam);
        $jam->forceFill(['status' => JamStatus::InSession])->save();

        return $jam;
    }

    /** Next song: ticks off the song on now. `from` is the song the person saw on now. */
    public function next(User $user, Jam $jam, int $from): Jam
    {
        $now = $this->nowFor($user, $jam, $from);
        $now->forceFill(['played_at' => now(), 'skipped_at' => null])->save();
        $this->standardSuggestions->check($now->loadMissing('song')->song);
        $this->closeIfDone($now->set);

        return $jam;
    }

    /** Skip: moves on without playing it. It can still be ticked off later. */
    public function skip(User $user, Jam $jam, int $from): Jam
    {
        $now = $this->nowFor($user, $jam, $from);
        $now->forceFill(['skipped_at' => now()])->save();
        $this->closeIfDone($now->set);

        return $jam;
    }

    /** Ends the set that's on here: it counts as played, and the songs left stay unplayed. */
    public function endSet(User $user, Jam $jam, int $from): Jam
    {
        $now = $this->nowFor($user, $jam, $from);
        $now->set->forceFill(['played_at' => now()])->save();

        return $jam;
    }

    /**
     * Puts the strip back on a song (Undo for Next song, Skip and ending a set): it's neither
     * played nor skipped, and its set is still to come.
     */
    public function back(User $user, Jam $jam, SetSong $setSong): Jam
    {
        Gate::forUser($user)->authorize('moveOn', RunningOrder::load($jam));
        $set = $this->setOn($jam, $setSong->set_id);

        DB::transaction(function () use ($setSong, $set): void {
            $setSong->forceFill(['played_at' => null, 'skipped_at' => null])->save();
            $set->forceFill(['played_at' => null, 'skipped_at' => null])->save();
        });

        return $jam;
    }

    /**
     * The running order, as the jam's set ids in the order they play.
     *
     * @param  list<int>  $setIds
     */
    public function arrange(User $user, Jam $jam, array $setIds): Jam
    {
        Gate::forUser($user)->authorize('arrange', $jam);
        $this->saveOrder($jam, $setIds);

        return $jam;
    }

    /**
     * Put on now (v1's Play): the set moves just ahead of the one that's on. That one ends there
     * if any of it was played, otherwise it's up next.
     */
    public function putOnNow(User $user, Jam $jam, Set $set): Jam
    {
        Gate::forUser($user)->authorize('arrange', RunningOrder::load($jam));
        $set = $this->setOn($jam, $set->id);

        if (! $set->setSongs->contains(fn (SetSong $setSong): bool => $setSong->isAvailable())) {
            throw ValidationException::withMessages(['set' => "Everything in {$set->name} has been played or skipped."]);
        }

        $now = RunningOrder::now($jam);

        DB::transaction(function () use ($jam, $set, $now): void {
            $set->forceFill(['played_at' => null, 'skipped_at' => null])->save();

            if ($now === null || $now->set_id === $set->id) {
                return;
            }

            $order = RunningOrder::sets($jam)->pluck('id')->reject(fn (int $id): bool => $id === $set->id)->values();
            $order->splice($order->search($now->set_id), 0, [$set->id]);
            $this->saveOrder($jam, $order->all());

            if ($now->set->setSongs->contains(fn (SetSong $setSong): bool => $setSong->played_at !== null)) {
                $now->set->forceFill(['played_at' => now()])->save();
            }
        });

        return $jam->unsetRelation('sets');
    }

    /** Skip tonight (v1's Postponed): its songs stay unplayed until it's brought back. */
    public function skipSet(User $user, Jam $jam, Set $set, bool $skipped): Jam
    {
        Gate::forUser($user)->authorize('arrange', $jam);
        $this->setOn($jam, $set->id)->forceFill(['skipped_at' => $skipped ? now() : null])->save();

        return $jam;
    }

    /**
     * Mark as played (v1's Finish), for a set that was played without anyone moving the strip:
     * its songs still to come are ticked off. Returns the ids ticked, for Undo.
     *
     * @return list<int>
     */
    public function markSetPlayed(User $user, Jam $jam, Set $set): array
    {
        Gate::forUser($user)->authorize('arrange', $jam);
        $set = $this->setOn($jam, $set->id);
        $ticked = $set->setSongs->filter(fn (SetSong $setSong): bool => $setSong->played_at === null)->values();

        DB::transaction(function () use ($set, $ticked): void {
            $ticked->each(fn (SetSong $setSong) => $setSong->forceFill(['played_at' => now(), 'skipped_at' => null])->save());
            $set->forceFill(['played_at' => now(), 'skipped_at' => null])->save();
        });

        $ticked->each(fn (SetSong $setSong) => $this->standardSuggestions->check($setSong->loadMissing('song')->song));

        return $ticked->pluck('id')->all();
    }

    /**
     * Undo for Mark as played: the set is still to come, and the songs it ticked are unticked.
     *
     * @param  list<int>  $setSongIds
     */
    public function markSetNotPlayed(User $user, Jam $jam, Set $set, array $setSongIds): Jam
    {
        Gate::forUser($user)->authorize('arrange', $jam);
        $set = $this->setOn($jam, $set->id);

        DB::transaction(function () use ($set, $setSongIds): void {
            $set->setSongs()->whereKey($setSongIds)->update(['played_at' => null]);
            $set->forceFill(['played_at' => null])->save();
        });

        return $jam;
    }

    /** The song on now, checked against the one the person saw: two people may tap at once. */
    private function nowFor(User $user, Jam $jam, int $from): SetSong
    {
        Gate::forUser($user)->authorize('moveOn', RunningOrder::load($jam));
        $now = RunningOrder::now($jam);

        if ($now === null || $now->id !== $from) {
            throw new StaleVersion(new JamSheetResource(Jam::loadForSheet($jam->unsetRelation('sets'), $user->person)), 'The jam has already moved on.');
        }

        return $now;
    }

    /** A set whose songs are all played or skipped is over: played if any of it was. */
    private function closeIfDone(Set $set): void
    {
        if ($set->setSongs->contains(fn (SetSong $setSong): bool => $setSong->isAvailable())) {
            return;
        }

        $wasPlayed = $set->setSongs->contains(fn (SetSong $setSong): bool => $setSong->played_at !== null);
        $set->forceFill($wasPlayed ? ['played_at' => now()] : ['skipped_at' => now()])->save();
    }

    private function setOn(Jam $jam, int $setId): Set
    {
        return RunningOrder::load($jam)->sets->firstWhere('id', $setId)
            ?? throw ValidationException::withMessages(['set' => "That set isn't on this jam."]);
    }

    /** @param  list<int>  $setIds */
    private function saveOrder(Jam $jam, array $setIds): void
    {
        $sets = $jam->sets()->get()->keyBy('id');

        if (count($setIds) !== $sets->count() || array_diff($setIds, $sets->keys()->all()) !== []) {
            throw ValidationException::withMessages(['set_ids' => 'The running order needs every set on this jam, once each.']);
        }

        foreach (array_values($setIds) as $index => $setId) {
            if ($sets[$setId]->running_order !== $index + 1) {
                $sets[$setId]->forceFill(['running_order' => $index + 1])->saveQuietly();
            }
        }
    }
}
