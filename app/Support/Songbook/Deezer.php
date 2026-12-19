<?php

namespace App\Support\Songbook;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;

/**
 * Songs and artists from Deezer's open search (no key), for whatever the songbook doesn't have yet.
 * The server asks, never the phone, and answers are kept for ten minutes. Original recordings are
 * favoured: live versions, covers, karaoke and tribute takes are left out, and only one recording of
 * each song is kept, the most played.
 *
 * Every lookup returns null when Deezer can't be reached, so the sheet can say why there's less.
 */
class Deezer
{
    /** How long an answer is kept, in seconds. */
    private const int KEEP_FOR = 600;

    /** A version tag or album that isn't the original studio recording. */
    private const string NOT_ORIGINAL = '/\b(?:live|karaoke|tribute|covers?|in the style of|made famous by|originally performed|instrumental|acoustic|unplugged|remix(?:ed)?|re-?recorded|demo|8-?bit|lullaby|piano version|orchestral)\b/i';

    /** An act that only records other people's songs. "Live" alone is a band, so it isn't here. */
    private const string NOT_ORIGINAL_ARTIST = '/\b(?:karaoke|tribute|cover band|covers|in the style of|made famous by|originally performed|lullaby|8-?bit)\b/i';

    public function __construct(private SongNormaliser $normaliser) {}

    /**
     * Songs matching what was typed, originals only, most played first.
     *
     * @return list<array{deezer_id: string, title: string, artist: string, album: string, duration_seconds: int|null}>|null
     */
    public function songs(string $typed, int $limit = 4): ?array
    {
        $tracks = $this->search('search', $this->query($typed));

        if ($tracks === null) {
            return null;
        }

        return collect($tracks)
            ->filter(fn (array $track): bool => isset($track['id'], $track['title'], $track['artist']['name']))
            ->reject(fn (array $track): bool => $this->isNotOriginal($track))
            ->sortByDesc(fn (array $track): int => (int) ($track['rank'] ?? 0))
            ->unique(fn (array $track): string => $this->normaliser->title((string) $track['title']))
            ->take($limit)
            ->map(fn (array $track): array => [
                'deezer_id' => (string) $track['id'],
                'title' => $this->normaliser->displayTitle((string) $track['title']),
                'artist' => (string) $track['artist']['name'],
                'album' => (string) ($track['album']['title'] ?? ''),
                'duration_seconds' => isset($track['duration']) && (int) $track['duration'] > 0 ? (int) $track['duration'] : null,
            ])
            ->values()
            ->all();
    }

    /**
     * Artist names matching what was typed, as Deezer spells them.
     *
     * @return list<string>|null
     */
    public function artists(string $typed, int $limit = 5): ?array
    {
        $artists = $this->search('search/artist', $typed);

        if ($artists === null) {
            return null;
        }

        return collect($artists)
            ->pluck('name')
            ->filter(fn (mixed $name): bool => is_string($name) && trim($name) !== '' && preg_match(self::NOT_ORIGINAL_ARTIST, $name) !== 1)
            ->map(fn (string $name): string => trim($name))
            ->unique(fn (string $name): string => $this->normaliser->artist($name))
            ->take($limit)
            ->values()
            ->all();
    }

    /**
     * A live take, cover, karaoke or tribute recording: by its version tag, the bracketed or dashed
     * end of its title ("Enter Sandman (Live)"), its album ("Live at Wembley") or its artist. The
     * title's own words don't count, so "Cover Me" and "Live and Let Die" stay.
     *
     * @param  array<string, mixed>  $track
     */
    private function isNotOriginal(array $track): bool
    {
        $title = (string) $track['title'];
        preg_match_all('/[\(\[]([^\)\]]*)[\)\]]|\s[-–—]\s(.*)$/u', $title, $tags);
        $versions = implode(' | ', [(string) ($track['title_version'] ?? ''), ...$tags[1], ...$tags[2]]);

        return preg_match(self::NOT_ORIGINAL, $versions) === 1
            || preg_match(self::NOT_ORIGINAL, (string) ($track['album']['title'] ?? '')) === 1
            || preg_match(self::NOT_ORIGINAL_ARTIST, (string) $track['artist']['name']) === 1;
    }

    /** "Megadeth - Symphony" reads better to Deezer as plain words. */
    private function query(string $typed): string
    {
        return trim((string) preg_replace('/\s+[-–—]\s+/u', ' ', $typed));
    }

    /**
     * One page of Deezer search results, kept for a while, or null when Deezer can't be reached.
     *
     * @return list<array<string, mixed>>|null
     */
    private function search(string $path, string $query): ?array
    {
        $query = trim($query);

        if ($query === '') {
            return [];
        }

        $key = 'deezer:'.$path.':'.sha1(mb_strtolower($query));
        $kept = Cache::get($key);

        if (is_array($kept)) {
            return $kept;
        }

        try {
            $response = Http::baseUrl((string) config('services.deezer.url'))
                ->acceptJson()
                ->timeout(6)
                ->get($path, ['q' => $query, 'limit' => 25]);
        } catch (ConnectionException) {
            return null;
        }

        $data = $response->json('data');

        if (! $response->successful() || $response->json('error') !== null || ! is_array($data)) {
            return null;
        }

        $results = array_values(array_filter($data, 'is_array'));
        Cache::put($key, $results, self::KEEP_FOR);

        return $results;
    }
}
