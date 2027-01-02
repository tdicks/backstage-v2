<?php

namespace App\Support;

use App\Enums\AttendanceStatus;
use App\Enums\JamStatus;
use App\Models\Attendance;
use App\Models\Jam;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;

/**
 * Estimated times for the running order (agreed 2026-12-24, mock-up
 * https://claude.ai/artifact/GkwBSewUt8wiMoF7qqgD9G). Never promised: worked out afresh from the
 * songs still to come, so dropped songs and extra ones correct themselves.
 *
 * A song lasts its length, or 4½ minutes when we don't know it. Between two songs each part costs
 * the time to clear off it and to set up on it (`parts.clear_seconds`, `parts.setup_seconds`), but
 * only where the person changes; an open part costs nothing, as nobody's there to change. Changes happen at the same
 * time, so a changeover is the slowest part plus 30 seconds for each other part that changes, at
 * most 5 minutes. Between sets it's worked out the same way, from the last song to the first.
 *
 * Times shown go up to the next 5 minutes, and lengths to the next 5 too.
 *
 * A set only gets a time when the person running it is going (or here, once check-in opens).
 * Needs the jam loaded for its sheet (`Jam::loadForSheet`).
 */
final class Timings
{
    /** A song we don't know the length of. */
    public const int UnknownSongSeconds = 270;

    /** Each part changing after the slowest. */
    public const int ExtraPartSeconds = 30;

    /** The most one changeover takes. */
    public const int MostChangeoverSeconds = 300;

    /**
     * @return array{
     *     finishes_at: string|null,
     *     spare_minutes: int|null,
     *     sets: list<array{
     *         set_id: int,
     *         starts_at: string|null,
     *         minutes: int,
     *         lineup_changes: int,
     *         is_owner_present: bool,
     *         owner: 'here'|'expected'|'not_going',
     *         aimed_at: string|null,
     *         minutes_off_aim: int|null,
     *         here: int,
     *         of: int,
     *         counts: 'here'|'going',
     *         waiting: list<array{name: string, arriving_at: string|null}>|null,
     *         songs: list<array{set_song_id: int, starts_at: string}>,
     *         open_parts: int
     *     }>
     * }|null
     */
    public static function for(Jam $jam, bool $showsWho): ?array
    {
        if ($jam->status === JamStatus::Finished) {
            return null;
        }

        $timezone = (string) config('app.jam_timezone');
        $isLive = $jam->status === JamStatus::InSession;
        $countsHere = RunningOrder::isCheckInOpen($jam);
        $now = CarbonImmutable::now($timezone);
        $clock = $isLive ? $now : RunningOrder::goesLiveAt($jam);

        if (! $isLive && $clock->lessThan($now) && RunningOrder::isTheDay($jam)) {
            $clock = $now;
        }

        $jamStartsAt = RunningOrder::goesLiveAt($jam);
        $attendances = $jam->attendances->keyBy('person_id');
        $onNow = RunningOrder::now($jam);
        $onStage = RunningOrder::onStage($jam);
        $lastLineup = null;
        $rows = [];
        /** @var array<int, array{setup: int, clear: int}> $parts */
        $parts = $jam->sets->flatMap(fn (Set $set) => $set->setSongs)->flatMap(fn (SetSong $setSong) => $setSong->slots)
            ->mapWithKeys(fn (Slot $slot): array => [$slot->part_id => ['setup' => $slot->part->setup_seconds, 'clear' => $slot->part->clear_seconds]])
            ->all();

        foreach (RunningOrder::sets($jam)->filter(fn (Set $set): bool => RunningOrder::isStillToCome($set)) as $set) {
            $songs = $set->setSongs->filter(fn (SetSong $setSong): bool => $setSong->isAvailable())->values();
            // A free jam is the host's: whoever added it needn't be on stage.
            $isOwnerPresent = $set->isFreeJam() || $set->owner_person_id === null || self::isPresent($attendances->get($set->owner_person_id), $countsHere);
            // Not here yet, or maybe: given the benefit of the doubt, so it keeps its time in case they
            // turn up. Only someone who said they aren't going loses it (agreed 2026-12-28, mock-up
            // https://claude.ai/artifact/V3R37d3XzyoimJNtSidoWW).
            $owner = $isOwnerPresent ? 'here' : (self::saidNotGoing($attendances->get($set->owner_person_id)) ? 'not_going' : 'expected');
            $people = $set->isFreeJam()
                ? collect()
                : $songs->flatMap(fn (SetSong $setSong) => $setSong->slots->pluck('person_id'))->filter()->push($set->owner_person_id)->filter()->unique()->values();
            $present = $people->filter(fn (int $personId): bool => self::isPresent($attendances->get($personId), $countsHere));
            $waiting = $showsWho
                ? $people->diff($present)->map(fn (int $personId): array => [
                    'name' => $attendances->get($personId)?->person->name ?? self::nameOn($songs, $personId),
                    'arriving_at' => $attendances->get($personId)?->arrivingAtForPeople(),
                ])->values()->all()
                : null;

            $seconds = 0;
            $changes = 0;
            $songStarts = [];
            $startsAt = null;
            $aimedAt = $set->aimed_at === null ? null : substr((string) $set->aimed_at, 0, 5);

            if ($set->isFreeJam()) {
                // A free jam takes its length (user decision 2027-01-02), or what's left of it once
                // it's on, at least a minute. Nobody's lineup is known, so the next set sets up from empty.
                $isOnStage = $onStage !== null && $onStage->id === $set->id;

                if (! $isOnStage && $aimedAt !== null && $clock->lessThan($aim = self::aimAt($aimedAt, $jamStartsAt))) {
                    $clock = $aim;
                }

                $startsAt = $clock;
                $seconds = $set->free_jam_minutes * 60;
                $left = $isOnStage && $set->started_at !== null ? max(60, $seconds - (int) $set->started_at->diffInSeconds($now)) : $seconds;
                $clock = $clock->addSeconds($left);
                $lastLineup = [];
            } elseif ($owner !== 'not_going') {
                $isOnNow = $onNow !== null && $onNow->set_id === $set->id;

                foreach ($songs as $index => $setSong) {
                    $lineup = self::lineup($setSong);
                    $changeover = $lastLineup === null ? 0 : self::changeover($lastLineup, $lineup, $parts);
                    $changes += $index > 0 && $changeover > 0 ? 1 : 0;
                    $length = $setSong->song->duration_seconds ?? self::UnknownSongSeconds;

                    if ($index === 0) {
                        // The set starts once the stage has changed over to it.
                        $clock = $clock->addSeconds($isOnNow ? 0 : $changeover);

                        // An aim is a time not to start before (agreed 2026-12-25): the night waits
                        // for it, and the sets after it count on from there.
                        if (! $isOnNow && $aimedAt !== null && $clock->lessThan($aim = self::aimAt($aimedAt, $jamStartsAt))) {
                            $clock = $aim;
                        }

                        $startsAt = $clock;
                    } else {
                        $clock = $clock->addSeconds($changeover);
                    }

                    if (! ($isOnNow && $index === 0)) {
                        $songStarts[] = ['set_song_id' => $setSong->id, 'starts_at' => self::roundedUp($clock)->format('H:i')];
                    }

                    if ($isOnNow && $index === 0) {
                        // The song on now: what's left of it, at least a minute.
                        $length = max(60, $length - self::playedFor($jam, $now));
                    }

                    $clock = $clock->addSeconds($length);
                    $seconds += $length + ($index === 0 ? 0 : $changeover);
                    $lastLineup = $lineup;
                }
            }

            $rows[] = [
                'set_id' => $set->id,
                'starts_at' => $startsAt === null ? null : self::roundedUp($startsAt)->format('H:i'),
                'minutes' => (int) (ceil($seconds / 300) * 5),
                'lineup_changes' => $changes,
                'is_owner_present' => $isOwnerPresent,
                'owner' => $owner,
                'aimed_at' => $aimedAt,
                'minutes_off_aim' => $startsAt === null || $aimedAt === null ? null : self::minutesOff(self::roundedUp($startsAt), $aimedAt, $jamStartsAt),
                'here' => $present->count(),
                'of' => $people->count(),
                'counts' => $countsHere ? 'here' : 'going',
                'waiting' => $waiting,
                'songs' => $songStarts,
                // An open part means it isn't ready, however many are here (agreed 2026-12-24).
                'open_parts' => $songs->sum(fn (SetSong $setSong): int => $setSong->slots->whereNull('person_id')->count()),
            ];
        }

        $finishesAt = $rows === [] ? null : $clock;
        $endsAt = self::endsAt($jam, $jamStartsAt);

        return [
            'finishes_at' => $finishesAt === null ? null : self::roundedUp($finishesAt)->format('H:i'),
            'spare_minutes' => $finishesAt === null || $endsAt === null ? null : (int) round(self::roundedUp($finishesAt)->diffInSeconds($endsAt, false) / 60),
            'sets' => $rows,
        ];
    }

    /**
     * Who's on each part of a song: part id (and which of that part, for two vocals) to person.
     * Open parts are left out: nobody's there to change over (fixed 2026-12-24).
     *
     * @return array<string, string>
     */
    private static function lineup(SetSong $setSong): array
    {
        $lineup = [];

        foreach ($setSong->slots->sortBy('position')->groupBy('part_id') as $partId => $slots) {
            foreach ($slots->values() as $index => $slot) {
                /** @var Slot $slot */
                if ($slot->person_id !== null) {
                    $lineup[$partId.'#'.$index] = 'person:'.$slot->person_id;
                }
            }
        }

        return $lineup;
    }

    /**
     * Seconds to change over from one lineup to the next.
     *
     * @param  array<string, string>  $from
     * @param  array<string, string>  $to
     * @param  array<int, array{setup: int, clear: int}>  $parts
     */
    private static function changeover(array $from, array $to, array $parts): int
    {
        $costs = [];

        foreach (array_unique([...array_keys($from), ...array_keys($to)]) as $key) {
            $before = $from[$key] ?? null;
            $after = $to[$key] ?? null;

            if ($before === $after) {
                continue;
            }

            $part = $parts[(int) strtok($key, '#')] ?? ['setup' => 60, 'clear' => 0];
            $cost = ($before === null ? 0 : $part['clear']) + ($after === null ? 0 : $part['setup']);

            if ($cost > 0) {
                $costs[] = $cost;
            }
        }

        if ($costs === []) {
            return 0;
        }

        return min(self::MostChangeoverSeconds, max($costs) + self::ExtraPartSeconds * (count($costs) - 1));
    }

    private static function saidNotGoing(?Attendance $attendance): bool
    {
        return $attendance !== null && $attendance->checked_in_at === null && $attendance->status === AttendanceStatus::NotComing;
    }

    private static function isPresent(?Attendance $attendance, bool $countsHere): bool
    {
        if ($attendance === null) {
            return false;
        }

        return $countsHere ? $attendance->checked_in_at !== null : $attendance->status === AttendanceStatus::Coming || $attendance->checked_in_at !== null;
    }

    /** @param  Collection<int, SetSong>  $songs */
    private static function nameOn(Collection $songs, int $personId): string
    {
        return $songs->flatMap(fn (SetSong $setSong) => $setSong->slots)->firstWhere('person_id', $personId)?->person?->name ?? 'Someone';
    }

    /** How long the song on now has been going: since the last song was ticked off. */
    private static function playedFor(Jam $jam, CarbonImmutable $now): int
    {
        $last = $jam->sets->flatMap(fn (Set $set) => $set->setSongs)
            ->map(fn (SetSong $setSong) => $setSong->played_at ?? $setSong->skipped_at)
            ->filter()
            ->max();

        return $last === null ? 0 : max(0, (int) CarbonImmutable::parse($last)->diffInSeconds($now));
    }

    /** Minutes the estimate is off the aim: positive is late. An aim before the jam's start is the next morning. */
    private static function minutesOff(CarbonImmutable $startsAt, string $aimedAt, CarbonImmutable $jamStartsAt): int
    {
        return (int) round(self::aimAt($aimedAt, $jamStartsAt)->diffInSeconds($startsAt, false) / 60);
    }

    /** "21:00" on the jam's night. An aim more than 6 hours before the jam's start is the next morning. */
    private static function aimAt(string $aimedAt, CarbonImmutable $jamStartsAt): CarbonImmutable
    {
        $aim = $jamStartsAt->setTimeFromTimeString($aimedAt);

        return $aim->lessThan($jamStartsAt->subHours(6)) ? $aim->addDay() : $aim;
    }

    /**
     * Shown times go up to the next 5 minutes, 20:42 → 20:45 (agreed 2026-12-24): clearly rough, and
     * people are ready early rather than late. The working-out keeps the exact time.
     */
    private static function roundedUp(CarbonImmutable $time): CarbonImmutable
    {
        $time = $time->startOfMinute()->addMinutes($time->second > 0 ? 1 : 0);
        $over = $time->minute % 5;

        return $over === 0 ? $time : $time->addMinutes(5 - $over);
    }

    private static function endsAt(Jam $jam, CarbonImmutable $jamStartsAt): ?CarbonImmutable
    {
        $end = $jam->endTimeForPeople();

        if ($end === null) {
            return null;
        }

        $endsAt = $jamStartsAt->setTimeFromTimeString($end);

        return $endsAt->lessThanOrEqualTo($jamStartsAt) ? $endsAt->addDay() : $endsAt;
    }
}
