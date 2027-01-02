<?php

namespace App\Support;

use App\Enums\JamStatus;
use App\Models\Jam;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use Illuminate\Support\Collection;

/**
 * The night's running order: a jam's sets in the order they play, which is separate from where
 * they sit on the sheet, and the song on now. The jam stores only which set is on stage
 * (`on_stage_set_id`, agreed 2026-12-24) and when it went on; the song on now follows the host's
 * ticks (see nextSongIn). The night starts empty; a set stays on stage until it's finished, taken
 * off or not tonight, and the stage is empty until the next is started.
 * Needs the jam's sets and their set songs loaded.
 */
final class RunningOrder
{
    /** A jam with no start time starts at this time on the day. */
    public const string DefaultStartTime = '19:00';

    /**
     * Sets placed in the running order first, then the rest in sheet order (so a set started
     * during the night goes to the end).
     *
     * @return Collection<int, Set>
     */
    public static function sets(Jam $jam): Collection
    {
        return $jam->sets->sortBy(fn (Set $set): array => [$set->running_order ?? PHP_INT_MAX, $set->position, $set->id])->values();
    }

    /** Not played or skipped, with a song left to play; a free jam has no songs, just its turn. */
    public static function isStillToCome(Set $set): bool
    {
        return $set->played_at === null
            && $set->skipped_at === null
            && ($set->isFreeJam() || $set->setSongs->contains(fn (SetSong $setSong): bool => $setSong->isAvailable()));
    }

    /**
     * The set on stage while the jam is in session. It stays there, even with every song ticked,
     * until the host says it's finished, takes it off stage or says not tonight (agreed 2026-12-25).
     */
    public static function onStage(Jam $jam): ?Set
    {
        if ($jam->status !== JamStatus::InSession || $jam->on_stage_set_id === null) {
            return null;
        }

        $set = $jam->sets->firstWhere('id', $jam->on_stage_set_id);

        return $set !== null && $set->played_at === null && $set->skipped_at === null ? $set : null;
    }

    /** The song on now, while the jam is in session: none once the set on stage is all ticked. */
    public static function now(Jam $jam): ?SetSong
    {
        $set = self::onStage($jam);

        return $set === null ? null : self::nextSongIn($set, $jam->on_stage_at);
    }

    /**
     * The host ticks songs off like a pen on paper (agreed 2026-12-25): the song on now is the first
     * one left after the furthest song ticked since the set went on, so ticking a later song passes
     * over the ones before it. With nothing ticked since, it's the first song left; with nothing left
     * after the furthest tick, the set's turn is over (null).
     */
    public static function nextSongIn(Set $set, ?CarbonInterface $onStageAt): ?SetSong
    {
        $songs = $set->setSongs->values();
        $furthest = $onStageAt === null ? null : $songs->keys()->reverse()->first(
            fn (int $index): bool => $songs[$index]->played_at?->greaterThanOrEqualTo($onStageAt) ?? false,
        );

        return $songs->slice($furthest === null ? 0 : $furthest + 1)->first(fn (SetSong $setSong): bool => $setSong->isAvailable());
    }

    /** The set to start next when nothing's on: the first still to come. */
    public static function upFirst(Jam $jam): ?Set
    {
        return self::sets($jam)->first(fn (Set $set): bool => self::isStillToCome($set));
    }

    /**
     * Where each set stands tonight, in running order: on now, still to come (with its place,
     * counting the one on now as 1st), played or skipped.
     *
     * @return list<array{set_id: int, state: 'on_now'|'to_come'|'played'|'skipped', place: int|null}>
     */
    public static function tonight(Jam $jam): array
    {
        $onStage = self::onStage($jam);
        $place = 0;

        return self::sets($jam)->map(function (Set $set) use ($onStage, &$place): array {
            $state = match (true) {
                $set->skipped_at !== null => 'skipped',
                $onStage !== null && $onStage->id === $set->id => 'on_now',
                $set->played_at !== null || ! self::isStillToCome($set) && $set->setSongs->contains(fn (SetSong $setSong): bool => $setSong->played_at !== null) => 'played',
                default => 'to_come',
            };

            return [
                'set_id' => $set->id,
                'state' => $state,
                'place' => in_array($state, ['on_now', 'to_come'], true) ? ++$place : null,
            ];
        })->all();
    }

    /** Whether this person is up there now: running the set that's on, or down for a part in it. */
    public static function isOnStage(Jam $jam, ?Person $person): bool
    {
        $set = self::onStage($jam);

        if ($person === null || $set === null) {
            return false;
        }

        return $set->owner_person_id === $person->id
            || $set->collaborators->contains('id', $person->id)
            || $set->setSongs->contains(fn (SetSong $setSong): bool => $setSong->slots->contains('person_id', $person->id));
    }

    /** When the jam is due to start: its start time on the day, in the jam's time zone. */
    public static function goesLiveAt(Jam $jam): CarbonImmutable
    {
        $time = $jam->startTimeForPeople() ?? self::DefaultStartTime;

        return CarbonImmutable::parse($jam->starts_on->toDateString().' '.$time, (string) config('app.jam_timezone'));
    }

    /** How long before the start "Are you here?" shows. */
    public const int CheckInOpensMinutesBefore = 60;

    /**
     * Whether people can check in: from an hour before the start on the day (or once it's been
     * started early) until the jam finishes.
     */
    public static function isCheckInOpen(Jam $jam): bool
    {
        return $jam->status === JamStatus::InSession
            || ($jam->status === JamStatus::Upcoming && self::isTheDay($jam) && self::goesLiveAt($jam)->subMinutes(self::CheckInOpensMinutesBefore)->isFuture() === false);
    }

    /** Whether it's the jam's day, in the jam's time zone. */
    public static function isTheDay(Jam $jam): bool
    {
        return $jam->starts_on->toDateString() === CarbonImmutable::now((string) config('app.jam_timezone'))->toDateString();
    }

    /** Loads what working out the night needs. */
    public static function load(Jam $jam): Jam
    {
        return $jam->loadMissing(['sets.collaborators', 'sets.setSongs.slots']);
    }
}
