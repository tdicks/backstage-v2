<?php

namespace App\Support\Songbook;

use App\Actions\Sets\AddSong;
use App\Enums\AttendanceStatus;
use App\Enums\JamStatus;
use App\Models\Attendance;
use App\Models\Capability;
use App\Models\Jam;
use App\Models\Part;
use App\Models\Song;
use App\Support\RunningOrder;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

/**
 * Who can play which part on a song, for the songbook's part badges, and who's at tonight's jam.
 * "Tonight" is a jam on today, or one in session. Until someone checks in it counts who said
 * they're going; once check-in is open and someone has checked in, it counts who's here.
 */
class PartCoverage
{
    /** Tonight's jam: one in session, else one on today that hasn't finished. */
    public static function tonightJam(): ?Jam
    {
        $inSession = Jam::query()->where('status', JamStatus::InSession)->orderBy('starts_on')->first();

        if ($inSession !== null) {
            return $inSession;
        }

        return Jam::query()
            ->where('status', JamStatus::Upcoming)
            ->orderBy('starts_on')
            ->get()
            ->first(fn (Jam $jam): bool => RunningOrder::isTheDay($jam));
    }

    /**
     * The people at tonight's jam, and whether that's who's here or who said they're going.
     *
     * @return array{counting: 'here'|'going', person_ids: list<int>}
     */
    public static function tonightPeople(Jam $jam): array
    {
        $attendances = $jam->attendances()
            ->whereHas('person', fn (Builder $person) => $person->whereNull('anonymised_at')->whereNull('merged_into_person_id'))
            ->get();
        $here = $attendances->filter(fn (Attendance $attendance): bool => $attendance->checked_in_at !== null);

        if (RunningOrder::isCheckInOpen($jam) && $here->isNotEmpty()) {
            return ['counting' => 'here', 'person_ids' => self::ids($here)];
        }

        return ['counting' => 'going', 'person_ids' => self::ids($attendances->filter(fn (Attendance $attendance): bool => $attendance->status === AttendanceStatus::Coming))];
    }

    /**
     * Each song's part badges: its usual parts (the default parts when it has none), then any
     * other part you play on it. Counts are of everyone, or only of `$onlyPeople` when given.
     *
     * @param  Collection<int, Song>  $songs
     * @param  list<int>|null  $onlyPeople
     * @return array<int, array{can_play: int, parts: list<array{id: int, name: string, short_name: string|null, can_play: int, is_yours: bool}>}>
     */
    public static function forSongs(Collection $songs, ?int $viewerId, ?array $onlyPeople = null): array
    {
        if ($songs->isEmpty()) {
            return [];
        }

        $songs->loadMissing(['usualParts' => fn ($parts) => $parts->where('is_active', true)]);
        $defaults = AddSong::defaultParts();
        $capabilities = Capability::query()
            ->whereIn('song_id', $songs->modelKeys())
            ->whereHas('person', fn (Builder $person) => $person->whereNull('anonymised_at')->whereNull('merged_into_person_id'))
            ->with('part')
            ->get()
            ->groupBy('song_id');

        return $songs->mapWithKeys(function (Song $song) use ($capabilities, $defaults, $viewerId, $onlyPeople): array {
            /** @var Collection<int, Capability> $all */
            $all = $capabilities->get($song->id, new Collection);
            $counted = $onlyPeople === null ? $all : $all->whereIn('person_id', $onlyPeople);
            $yours = $all->where('person_id', $viewerId);
            $parts = ($song->usualParts->isNotEmpty() ? $song->usualParts : $defaults)
                ->concat($yours->pluck('part')->sortBy(['position', 'name']))
                ->unique('id');

            return [$song->id => [
                'can_play' => $counted->pluck('person_id')->unique()->count(),
                'parts' => $parts->map(fn (Part $part): array => [
                    'id' => (int) $part->id,
                    'name' => $part->name,
                    'short_name' => $part->short_name,
                    'can_play' => $counted->where('part_id', $part->id)->pluck('person_id')->unique()->count(),
                    'is_yours' => $yours->contains('part_id', $part->id),
                ])->values()->all(),
            ]];
        })->all();
    }

    /**
     * @param  Collection<int, Attendance>  $attendances
     * @return list<int>
     */
    private static function ids(Collection $attendances): array
    {
        return $attendances->pluck('person_id')->map(fn (mixed $id): int => (int) $id)->unique()->values()->all();
    }
}
