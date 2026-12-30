<?php

namespace App\Support\Suggestions;

use App\Models\Person;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * What someone's own history says about them, for part suggestions (agreed 2026-12-30): the songs
 * and parts they know, what they've played and when, the artists, genres and decades they play
 * most, and who they've played with. Built per request from four grouped queries, never stored.
 */
final readonly class PlayerProfile
{
    /** How many of your latest played sets decide who your regular bandmates are. */
    public const int RECENT_SETS = 10;

    /** In at least this share of your recent sets, someone's a regular, and doesn't count as a reason. */
    public const float REGULAR_SHARE = 0.6;

    /** A genre or decade you "play a lot of": at least this many songs, and this share of them. */
    public const int OFTEN_SONGS = 3;

    public const float OFTEN_SHARE = 0.3;

    /**
     * @param  array<string, true>  $known  "song:part" you know
     * @param  array<int, CarbonImmutable>  $playedSongs  song id => when you last played it
     * @param  array<string, true>  $playedParts  "song:part" you've played
     * @param  array<int, string>  $playedPartNames  song id => the part you last played it on
     * @param  array<string, string>  $artists  normalised artist => how it's written
     * @param  list<string>  $genres  the genres you play a lot of, most first
     * @param  list<int>  $decades  the decades you play a lot of (1970 for the 70s), most first
     * @param  array<int, true>  $playedWith  people you've played with, not your regulars
     */
    public function __construct(
        public array $known,
        public array $playedSongs,
        public array $playedParts,
        public array $playedPartNames,
        public array $artists,
        public array $genres,
        public array $decades,
        public array $playedWith,
    ) {}

    public static function for(Person $person): self
    {
        $known = DB::table('capabilities')
            ->where('person_id', $person->id)
            ->get(['song_id', 'part_id'])
            ->mapWithKeys(fn (object $row): array => [$row->song_id.':'.$row->part_id => true])
            ->all();

        // Everything you've played: one row per song you were on, with its part, artist and year.
        $played = DB::table('slots')
            ->join('set_songs', 'set_songs.id', '=', 'slots.set_song_id')
            ->join('songs', 'songs.id', '=', 'set_songs.song_id')
            ->join('parts', 'parts.id', '=', 'slots.part_id')
            ->where('slots.person_id', $person->id)
            ->whereNotNull('set_songs.played_at')
            ->orderBy('set_songs.played_at')
            ->get(['set_songs.song_id', 'set_songs.set_id', 'set_songs.played_at', 'slots.part_id', 'parts.name as part', 'songs.artist', 'songs.normalised_artist', 'songs.year']);

        $playedSongs = [];
        $playedParts = [];
        $playedPartNames = [];
        $artists = [];

        foreach ($played as $row) {
            $playedSongs[(int) $row->song_id] = CarbonImmutable::parse($row->played_at);
            $playedParts[$row->song_id.':'.$row->part_id] = true;
            $playedPartNames[(int) $row->song_id] = (string) $row->part;
            $artists[(string) $row->normalised_artist] = (string) $row->artist;
        }

        $songYears = $played->unique('song_id')->pluck('year', 'song_id');
        $genreCounts = DB::table('genre_song')
            ->join('genres', 'genres.id', '=', 'genre_song.genre_id')
            ->whereIn('genre_song.song_id', $songYears->keys())
            ->get(['genres.name'])
            ->countBy('name');

        return new self(
            known: $known,
            playedSongs: $playedSongs,
            playedParts: $playedParts,
            playedPartNames: $playedPartNames,
            artists: $artists,
            genres: self::often($genreCounts, $songYears->count()),
            decades: array_map('intval', self::often($songYears->filter()->map(fn ($year): int => intdiv((int) $year, 10) * 10)->countBy(), $songYears->count())),
            playedWith: self::playedWith($person, $played->pluck('set_id')->unique()->values()),
        );
    }

    /** No history at all: nothing to say about you. */
    public static function none(): self
    {
        return new self([], [], [], [], [], [], [], []);
    }

    /**
     * What you play a lot of, most first.
     *
     * @param  Collection<array-key, int>  $counts
     * @return list<string|int>
     */
    private static function often(Collection $counts, int $songs): array
    {
        return $counts
            ->filter(fn (int $count): bool => $count >= self::OFTEN_SONGS && $count >= $songs * self::OFTEN_SHARE)
            ->sortDesc()
            ->keys()
            ->values()
            ->all();
    }

    /**
     * People you've been on a played set with, leaving out your regulars: anyone in at least 60%
     * of your latest sets (with at least three to go on), so suggestions don't keep pairing you
     * with the same faces.
     *
     * @param  Collection<int, int>  $setIds  in the order you played them
     * @return array<int, true>
     */
    private static function playedWith(Person $person, Collection $setIds): array
    {
        if ($setIds->isEmpty()) {
            return [];
        }

        $people = DB::table('slots')
            ->join('set_songs', 'set_songs.id', '=', 'slots.set_song_id')
            ->whereIn('set_songs.set_id', $setIds)
            ->whereNotNull('set_songs.played_at')
            ->whereNotNull('slots.person_id')
            ->where('slots.person_id', '!=', $person->id)
            ->distinct()
            ->get(['set_songs.set_id', 'slots.person_id']);
        $recent = $setIds->reverse()->take(self::RECENT_SETS);
        $regulars = $recent->count() < 3 ? collect() : $people
            ->whereIn('set_id', $recent->all())
            ->countBy('person_id')
            ->filter(fn (int $sets): bool => $sets >= $recent->count() * self::REGULAR_SHARE)
            ->keys();

        return $people->pluck('person_id')
            ->unique()
            ->reject(fn ($id): bool => $regulars->contains($id))
            ->mapWithKeys(fn ($id): array => [(int) $id => true])
            ->all();
    }
}
