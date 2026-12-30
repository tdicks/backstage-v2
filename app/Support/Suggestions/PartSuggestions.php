<?php

namespace App\Support\Suggestions;

use App\Http\Resources\V1\OpenPartsResource;
use App\Models\Slot;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Scores open parts for one person from their own history (agreed 2026-12-30), and says why in
 * one line. Reusable wherever open parts are listed. The weights:
 *
 * - you know this song on this part: 5
 * - you've played this song on this part: 4, or on another part: 2
 * - you've played the artist: 2
 * - a genre or decade you play a lot of: 1 each
 * - a standard: 1
 * - people on the set you've played with (not your regulars): 0.5 each, at most 1 a set
 *
 * The reason is the heaviest signal, never who's on the set: almost everyone has played with
 * someone, so it says nothing.
 */
final class PartSuggestions
{
    public const float KNOWS = 5;

    public const float PLAYED_THIS_PART = 4;

    public const float PLAYED_OTHER_PART = 2;

    public const float ARTIST = 2;

    public const float GENRE = 1;

    public const float DECADE = 1;

    public const float STANDARD = 1;

    public const float PLAYED_WITH_EACH = 0.5;

    public const float PLAYED_WITH_MOST = 1;

    /**
     * A score and a reason for each open slot.
     *
     * @param  Collection<int, Slot>  $slots  with setSong.song and the set's people loaded
     * @return array<int, array{score: float, reason: string|null}> by slot id
     */
    public function score(Collection $slots, PlayerProfile $profile, ?int $me): array
    {
        $genres = DB::table('genre_song')
            ->join('genres', 'genres.id', '=', 'genre_song.genre_id')
            ->whereIn('genre_song.song_id', $slots->map(fn (Slot $slot): int => $slot->setSong->song_id)->unique()->values())
            ->orderBy('genre_song.position')
            ->get(['genre_song.song_id', 'genres.name'])
            ->groupBy('song_id')
            ->map(fn (Collection $rows): array => $rows->pluck('name')->all());
        $bandmates = [];
        $scores = [];

        foreach ($slots as $slot) {
            $song = $slot->setSong->song;
            $key = $song->id.':'.$slot->part_id;
            /** @var list<array{float, string|null}> $signals */
            $signals = [];

            if (isset($profile->known[$key])) {
                $signals[] = [self::KNOWS, 'You know this song'];
            }

            if (isset($profile->playedParts[$key])) {
                $signals[] = [self::PLAYED_THIS_PART, 'You played this song '.self::when($profile->playedSongs[$song->id])];
            } elseif (isset($profile->playedSongs[$song->id])) {
                $signals[] = [self::PLAYED_OTHER_PART, 'You played this song on '.mb_strtolower($profile->playedPartNames[$song->id])];
            }

            if (! isset($profile->playedSongs[$song->id]) && isset($profile->artists[$song->normalised_artist])) {
                $signals[] = [self::ARTIST, "You’ve played {$profile->artists[$song->normalised_artist]} before"];
            }

            $genre = collect($genres->get($song->id, []))->first(fn (string $name): bool => in_array($name, $profile->genres, true));

            if ($genre !== null) {
                $signals[] = [self::GENRE, "You play a lot of {$genre}"];
            }

            if ($song->year !== null && in_array(intdiv($song->year, 10) * 10, $profile->decades, true)) {
                $signals[] = [self::DECADE, 'You play a lot of '.self::decade($song->year).' songs'];
            }

            if ($song->is_standard) {
                $signals[] = [self::STANDARD, 'A standard'];
            }

            $setId = $slot->setSong->set_id;
            $bandmates[$setId] ??= min(self::PLAYED_WITH_MOST, self::PLAYED_WITH_EACH * OpenPartsResource::peopleOn($slot->setSong->set, $me)
                ->filter(fn ($person): bool => isset($profile->playedWith[$person->id]))
                ->count());
            $signals[] = [$bandmates[$setId], null];

            $heaviest = collect($signals)->filter(fn (array $signal): bool => $signal[1] !== null)->sortByDesc(fn (array $signal): float => $signal[0])->first();
            $scores[$slot->id] = [
                'score' => (float) array_sum(array_column($signals, 0)),
                'reason' => $heaviest[1] ?? null,
            ];
        }

        return $scores;
    }

    /**
     * The open slots, best first: sets by their best song, songs within a set by their best part,
     * and the order they came in where scores tie.
     *
     * @param  Collection<int, Slot>  $slots
     * @param  array<int, array{score: float, reason: string|null}>  $scores
     * @return Collection<int, Slot>
     */
    public static function bestFirst(Collection $slots, array $scores): Collection
    {
        $place = $slots->values()->mapWithKeys(fn (Slot $slot, int $index): array => [$slot->id => $index]);
        $bestOf = fn (string $by): Collection => $slots->groupBy($by)->map(fn (Collection $group): float => $group->max(fn (Slot $slot): float => $scores[$slot->id]['score'] ?? 0));
        $sets = $bestOf('setSong.set_id');
        $songs = $bestOf('set_song_id');
        $setPlace = $slots->values()->reverse()->mapWithKeys(fn (Slot $slot, int $index): array => [$slot->setSong->set_id => $index]);

        return $slots->sortBy([
            fn (Slot $a, Slot $b): int => $sets[$b->setSong->set_id] <=> $sets[$a->setSong->set_id],
            fn (Slot $a, Slot $b): int => $setPlace[$a->setSong->set_id] <=> $setPlace[$b->setSong->set_id],
            fn (Slot $a, Slot $b): int => $songs[$b->set_song_id] <=> $songs[$a->set_song_id],
            fn (Slot $a, Slot $b): int => $place[$a->id] <=> $place[$b->id],
        ])->values();
    }

    /** "in November", or "in March 2025" when it wasn't in the last year. */
    private static function when(CarbonImmutable $at): string
    {
        return 'in '.($at->greaterThan(now()->subYear()) ? $at->format('F') : $at->format('F Y'));
    }

    /** "70s", "2000s", "2010s". */
    private static function decade(int $year): string
    {
        $decade = intdiv($year, 10) * 10;

        return $decade >= 2000 || $decade < 1900 ? $decade.'s' : ($decade - 1900).'s';
    }
}
