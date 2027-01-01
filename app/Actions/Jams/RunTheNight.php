<?php

namespace App\Actions\Jams;

use App\Enums\JamStatus;
use App\Exceptions\StaleVersion;
use App\Http\Resources\V1\JamSheetResource;
use App\Models\Jam;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\SlotInterest;
use App\Models\User;
use App\Support\Notices;
use App\Support\RunningOrder;
use Carbon\CarbonInterface;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;
use InvalidArgumentException;

/**
 * Running the night from the sheet: starting and finishing the jam, Next song, Skip and ending a
 * set early, starting a set when nothing's on, and the running order. Only the set on stage is
 * stored, never the song (see RunningOrder), so every Undo is just the opposite change. The one
 * notice is a set going on stage (Start set, Put on now): its people hear on their phones once the
 * Undo has gone, if it's still on (user decision 2027-01-01).
 */
class RunTheNight
{
    public function __construct(private Notices $notices) {}

    /** Ending a free jam: whatever goes on next, or nothing, it's over. */
    private const NoFreeJam = ['free_jam_started_at' => null, 'free_jam_name' => null];

    public function start(User $user, Jam $jam): Jam
    {
        Gate::forUser($user)->authorize('startJam', $jam);

        // Only ever started by hand (user decision 2026-12-30). Nothing's on until the host starts
        // the first set (agreed 2026-12-24).
        $jam->forceFill(['status' => JamStatus::InSession, 'on_stage_set_id' => null, ...self::NoFreeJam])->save();

        return $jam;
    }

    public function unstart(User $user, Jam $jam): Jam
    {
        Gate::forUser($user)->authorize('unstartJam', $jam);
        $jam->forceFill(['status' => JamStatus::Upcoming, 'on_stage_set_id' => null, ...self::NoFreeJam])->save();

        return $jam;
    }

    public function finish(User $user, Jam $jam): Jam
    {
        Gate::forUser($user)->authorize('finishJam', $jam);
        $jam->forceFill(['status' => JamStatus::Finished, 'is_taking_names' => false, ...self::NoFreeJam])->save();
        SlotInterest::clearFinishedJams();

        return $jam;
    }

    /**
     * Opens a finished jam again: back in session (Undo for finishing it, or "Open the jam again"),
     * or back to upcoming from the back office. Sign-ups stay closed unless asked to open them.
     */
    public function reopen(User $user, Jam $jam, JamStatus $to = JamStatus::InSession, bool $openSignUps = false): Jam
    {
        Gate::forUser($user)->authorize('reopenJam', $jam);

        if ($to === JamStatus::Finished) {
            throw new InvalidArgumentException('A jam opened again is upcoming or in session.');
        }

        $jam->forceFill(['status' => $to, ...($openSignUps ? ['is_taking_names' => true] : [])])->save();

        return $jam;
    }

    /** Next song: ticks off the song on now. `from` is the song the person saw on now. */
    public function next(User $user, Jam $jam, int $from): Jam
    {
        $now = $this->nowFor($user, $jam, $from);
        $now->forceFill(['played_at' => now(), 'skipped_at' => null])->save();
        $this->closeIfDone($jam, $now->set);

        return $jam;
    }

    /** Skip: moves on without playing it. It can still be ticked off later. */
    public function skip(User $user, Jam $jam, int $from): Jam
    {
        $now = $this->nowFor($user, $jam, $from);
        $now->forceFill(['skipped_at' => now()])->save();
        $this->closeIfDone($jam, $now->set);

        return $jam;
    }

    /**
     * Starts a set when nothing's on (agreed 2026-12-24): it goes on stage, ahead of the others
     * still to come. Undo is clearing the stage (and the running order as it was).
     */
    public function startSet(User $user, Jam $jam, Set $set): Jam
    {
        Gate::forUser($user)->authorize('moveOn', RunningOrder::load($jam));

        if (RunningOrder::onStage($jam) !== null) {
            throw new StaleVersion(new JamSheetResource(Jam::loadForSheet($jam->unsetRelation('sets'), $user->person)), 'Something is already on.');
        }

        $set = $this->setOn($jam, $set->id);

        if (! RunningOrder::isStillToCome($set)) {
            throw ValidationException::withMessages(['set' => "Everything in {$set->name} has been played or skipped."]);
        }

        DB::transaction(function () use ($jam, $set): void {
            $this->putFirst($jam, $set);
            $jam->forceFill(['on_stage_set_id' => $set->id, 'on_stage_at' => now(), ...self::NoFreeJam])->save();
        });

        $this->notices->onStage($set, $user->person);

        return $jam->unsetRelation('sets');
    }

    /**
     * The set on stage is finished (agreed 2026-12-25): it counts as played, songs left unticked
     * count as not played, and the stage is empty. Undo is backOnStage.
     */
    public function finishSet(User $user, Jam $jam, Set $set): Jam
    {
        Gate::forUser($user)->authorize('moveOn', RunningOrder::load($jam));
        $onStage = RunningOrder::onStage($jam);

        if ($onStage === null || $onStage->id !== $set->id) {
            throw new StaleVersion(new JamSheetResource(Jam::loadForSheet($jam->unsetRelation('sets'), $user->person)), "{$set->name} isn't on stage.");
        }

        DB::transaction(function () use ($jam, $onStage): void {
            $onStage->forceFill(['played_at' => now()])->save();
            $jam->forceFill(['on_stage_set_id' => null])->save();
        });

        return $jam->unsetRelation('sets');
    }

    /**
     * Puts a set back on stage as it was (Undo for Finished, Off stage and Put on now): `since` is
     * when it first went on, so the song on now follows the same ticks.
     */
    public function backOnStage(User $user, Jam $jam, Set $set, ?CarbonInterface $since): Jam
    {
        Gate::forUser($user)->authorize('moveOn', RunningOrder::load($jam));
        $set = $this->setOn($jam, $set->id);

        DB::transaction(function () use ($jam, $set, $since): void {
            $set->forceFill(['played_at' => null, 'skipped_at' => null])->save();
            $jam->forceFill(['on_stage_set_id' => $set->id, 'on_stage_at' => $since ?? now(), ...self::NoFreeJam])->save();
        });

        return $jam->unsetRelation('sets');
    }

    /**
     * Clears the stage: nothing's on. Off stage for a set that will be back later (agreed 2026-12-25:
     * it goes back in line with its ticks kept), Undo for starting a set, and the end of a free jam.
     */
    public function clearStage(User $user, Jam $jam): Jam
    {
        Gate::forUser($user)->authorize('moveOn', RunningOrder::load($jam));
        $jam->forceFill(['on_stage_set_id' => null, ...self::NoFreeJam])->save();

        return $jam;
    }

    /**
     * A free jam (agreed 2026-12-24): something on stage that isn't a set, while nothing else is
     * on. `since` is only for Undo of ending one, so it keeps its start time.
     */
    public function startFreeJam(User $user, Jam $jam, ?string $name, ?CarbonInterface $since = null): Jam
    {
        Gate::forUser($user)->authorize('moveOn', RunningOrder::load($jam));

        if (RunningOrder::onStage($jam) !== null || $jam->free_jam_started_at !== null) {
            throw new StaleVersion(new JamSheetResource(Jam::loadForSheet($jam->unsetRelation('sets'), $user->person)), 'Something is already on.');
        }

        $jam->forceFill(['on_stage_set_id' => null, 'free_jam_started_at' => $since ?? now(), 'free_jam_name' => self::freeJamName($name)])->save();

        return $jam;
    }

    /** Names the free jam that's on ("Birthday song for Jo"), or back to just "Free jam" (null). */
    public function nameFreeJam(User $user, Jam $jam, ?string $name): Jam
    {
        Gate::forUser($user)->authorize('moveOn', RunningOrder::load($jam));

        if ($jam->free_jam_started_at === null) {
            throw ValidationException::withMessages(['name' => "There's no free jam on."]);
        }

        $jam->forceFill(['free_jam_name' => self::freeJamName($name)])->save();

        return $jam;
    }

    private static function freeJamName(?string $name): ?string
    {
        $name = trim((string) $name);

        return $name === '' ? null : $name;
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

        DB::transaction(function () use ($jam, $setSong, $set): void {
            $setSong->forceFill(['played_at' => null, 'skipped_at' => null])->save();
            $set->forceFill(['played_at' => null, 'skipped_at' => null])->save();
            $jam->forceFill(['on_stage_set_id' => $set->id, ...self::NoFreeJam])->save();
        });

        return $jam;
    }

    /**
     * The running order, as the jam's set ids in the order they play.
     *
     * `$correcting`: an admin in the back office, on any day, after the jam too.
     *
     * @param  list<int>  $setIds
     */
    public function arrange(User $user, Jam $jam, array $setIds, bool $correcting = false): Jam
    {
        Gate::forUser($user)->authorize($correcting ? 'update' : 'plan', $jam);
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

        $onStage = RunningOrder::onStage($jam);

        DB::transaction(function () use ($jam, $set, $onStage): void {
            $set->forceFill(['played_at' => null, 'skipped_at' => null])->save();
            $jam->forceFill(['on_stage_set_id' => $set->id, 'on_stage_at' => now(), ...self::NoFreeJam])->save();

            if ($onStage === null) {
                $this->putFirst($jam, $set);

                return;
            }

            if ($onStage->id === $set->id) {
                return;
            }

            $order = RunningOrder::sets($jam)->pluck('id')->reject(fn (int $id): bool => $id === $set->id)->values();
            $order->splice($order->search($onStage->id), 0, [$set->id]);
            $this->saveOrder($jam, $order->all());

            if ($onStage->setSongs->contains(fn (SetSong $setSong): bool => $setSong->played_at !== null)) {
                $onStage->forceFill(['played_at' => now()])->save();
            }
        });

        if ($onStage?->id !== $set->id) {
            $this->notices->onStage($set, $user->person);
        }

        return $jam->unsetRelation('sets');
    }

    /** Skip (v1's Postponed; "Not tonight" until 2027-01-01): its songs stay unplayed until it's brought back. Any day before the jam finishes. */
    public function skipSet(User $user, Jam $jam, Set $set, bool $skipped): Jam
    {
        Gate::forUser($user)->authorize('plan', $jam);
        $this->setOn($jam, $set->id)->forceFill(['skipped_at' => $skipped ? now() : null])->save();

        return $jam;
    }

    /** Aims a set at roughly a time, or stops aiming it (null). The running order is unchanged. */
    public function aim(User $user, Jam $jam, Set $set, ?string $aimedAt): Jam
    {
        Gate::forUser($user)->authorize('aim', $jam);
        $this->setOn($jam, $set->id)->forceFill(['aimed_at' => $aimedAt])->save();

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

    /**
     * Not played after all: the set and every song on it are neither played nor skipped. While the
     * jam is on, the set comes up next, after the set on now, rather than taking over from it.
     * Returns how it was, for Undo.
     *
     * @return array{set: array{played_at: ?string, skipped_at: ?string}, songs: list<array{id: int, played_at: ?string, skipped_at: ?string}>, running_order: list<int>}
     */
    public function resetSet(User $user, Jam $jam, Set $set): array
    {
        $set = $this->setOn($jam, $set->id);
        Gate::forUser($user)->authorize('resetPlayed', $set->setRelation('jam', $jam));
        $was = $this->howItWas($jam, $set);
        $now = $jam->status === JamStatus::InSession ? RunningOrder::now($jam) : null;

        DB::transaction(function () use ($jam, $set, $now): void {
            $set->setSongs()->update(['played_at' => null, 'skipped_at' => null]);
            $set->forceFill(['played_at' => null, 'skipped_at' => null])->save();

            // It comes back in line, not back on stage.
            if ($jam->on_stage_set_id === $set->id) {
                $jam->forceFill(['on_stage_set_id' => null])->save();
            }

            if ($now !== null && $now->set_id !== $set->id) {
                $order = RunningOrder::sets($jam)->pluck('id')->reject(fn (int $id): bool => $id === $set->id)->values();
                $order->splice((int) $order->search($now->set_id) + 1, 0, [$set->id]);
                $this->saveOrder($jam, $order->all());
            }
        });

        return $was;
    }

    /**
     * Undo for Not played after all: the set, its songs and the running order as they were.
     *
     * @param  array{set: array{played_at: ?string, skipped_at: ?string}, songs: list<array{id: int, played_at: ?string, skipped_at: ?string}>, running_order: list<int>}  $was
     */
    public function restoreSet(User $user, Jam $jam, Set $set, array $was): Jam
    {
        $set = $this->setOn($jam, $set->id);
        Gate::forUser($user)->authorize('resetPlayed', $set->setRelation('jam', $jam));
        $songs = $set->setSongs->keyBy('id');

        DB::transaction(function () use ($jam, $set, $songs, $was): void {
            foreach ($was['songs'] as $song) {
                $songs->get($song['id'])?->forceFill(['played_at' => $song['played_at'], 'skipped_at' => $song['skipped_at']])->save();
            }

            $set->forceFill(['played_at' => $was['set']['played_at'], 'skipped_at' => $was['set']['skipped_at']])->save();

            if ($jam->status !== JamStatus::Finished && $was['running_order'] !== []) {
                $this->saveOrder($jam, $was['running_order']);
            }
        });

        return $jam;
    }

    /** @return array{set: array{played_at: ?string, skipped_at: ?string}, songs: list<array{id: int, played_at: ?string, skipped_at: ?string}>, running_order: list<int>} */
    private function howItWas(Jam $jam, Set $set): array
    {
        return [
            'set' => ['played_at' => $set->played_at?->toIso8601String(), 'skipped_at' => $set->skipped_at?->toIso8601String()],
            'songs' => $set->setSongs->map(fn (SetSong $setSong): array => [
                'id' => $setSong->id,
                'played_at' => $setSong->played_at?->toIso8601String(),
                'skipped_at' => $setSong->skipped_at?->toIso8601String(),
            ])->values()->all(),
            'running_order' => RunningOrder::sets($jam)->pluck('id')->map(fn ($id): int => (int) $id)->values()->all(),
        ];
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

    /** A set with nothing left after its furthest tick is over: played if any of it was. */
    private function closeIfDone(Jam $jam, Set $set): void
    {
        if (RunningOrder::nextSongIn($set, $jam->on_stage_at) !== null) {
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

    /** Moves a set ahead of the others still to come; played and skipped sets keep their places. */
    private function putFirst(Jam $jam, Set $set): void
    {
        $sets = RunningOrder::sets($jam)->reject(fn (Set $candidate): bool => $candidate->id === $set->id)->values();
        $order = $sets->pluck('id')->map(fn ($id): int => (int) $id)->values();
        $toCome = $sets->search(fn (Set $candidate): bool => RunningOrder::isStillToCome($candidate));
        $order->splice($toCome === false ? $order->count() : $toCome, 0, [$set->id]);
        $this->saveOrder($jam, $order->all());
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
