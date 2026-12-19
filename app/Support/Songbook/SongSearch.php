<?php

namespace App\Support\Songbook;

use App\Models\Song;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;

/**
 * Finds songbook songs from what someone typed, compared through the normaliser so spelling,
 * accents and a leading "The" don't matter. Standards come first, then titles that start with it.
 *
 * Typing both at once ("Megadeth - Symphony of Destruction", "Enter Sandman by Metallica") is
 * understood: songs matching the two halves come first, whichever way round they were written.
 */
class SongSearch
{
    /** A spaced dash of any kind, between the two halves. */
    private const string DASH = '/\s+[-–—]\s+/u';

    public function __construct(private SongNormaliser $normaliser) {}

    /**
     * @return Collection<int, Song>
     */
    public function find(string $typed, int $limit = 8): Collection
    {
        $title = $this->normaliser->title($typed);
        $artist = $this->normaliser->artist($typed);
        $halves = $this->halves($typed);

        if ($title === '' && $artist === '') {
            return new Collection;
        }

        $pairs = $halves === null ? [] : [
            [$this->normaliser->title($halves[1]), $this->normaliser->artist($halves[0])],
            [$this->normaliser->title($halves[0]), $this->normaliser->artist($halves[1])],
        ];

        return Song::query()
            ->with('usualParts')
            ->where(function (Builder $query) use ($title, $artist, $pairs): void {
                $query->where('normalised_title', 'like', "%{$title}%")->orWhere('normalised_artist', 'like', "%{$artist}%");

                foreach ($pairs as [$pairTitle, $pairArtist]) {
                    $query->orWhere(fn (Builder $pair) => $pair->where('normalised_title', 'like', "%{$pairTitle}%")->where('normalised_artist', 'like', "%{$pairArtist}%"));
                }
            })
            ->when($pairs !== [], fn (Builder $query) => $query->orderByRaw(
                'case when (normalised_title like ? and normalised_artist like ?) or (normalised_title like ? and normalised_artist like ?) then 0 else 1 end',
                ["%{$pairs[0][0]}%", "%{$pairs[0][1]}%", "%{$pairs[1][0]}%", "%{$pairs[1][1]}%"],
            ))
            ->orderByDesc('is_standard')
            ->orderByRaw('case when normalised_title like ? then 0 else 1 end', ["{$title}%"])
            ->orderBy('title')
            ->limit($limit)
            ->get();
    }

    /**
     * When the typing holds both the song and who it's by, which is which, for writing a new song
     * in. With a dash, a side that's an artist already in the songbook is the artist; failing that,
     * "Artist - Song", the usual way round. "X by Y" counts only when Y is an artist the songbook
     * knows, since plenty of titles have "by" in them ("Stand by Me").
     *
     * @return array{title: string, artist: string}|null
     */
    public function writtenAs(string $typed): ?array
    {
        $halves = $this->halves($typed);

        if ($halves === null) {
            return null;
        }

        [$first, $second] = $halves;
        $isKnownArtist = fn (string $name): bool => Song::query()->where('normalised_artist', $this->normaliser->artist($name))->exists();

        if (preg_match(self::DASH, $typed) !== 1) {
            return $isKnownArtist($second) ? ['title' => $first, 'artist' => $second] : null;
        }

        if (! $isKnownArtist($first) && $isKnownArtist($second)) {
            return ['title' => $first, 'artist' => $second];
        }

        return ['title' => $second, 'artist' => $first];
    }

    /**
     * The two halves of "A - B" (split at the first dash) or, with no dash, "A by B" (split at the
     * last "by"), or null.
     *
     * @return array{0: string, 1: string}|null
     */
    private function halves(string $typed): ?array
    {
        $typed = trim($typed);
        $parts = preg_split(self::DASH, $typed, 2);

        if ($parts === false || count($parts) !== 2) {
            $at = mb_strripos($typed, ' by ');
            $parts = $at === false ? [] : [mb_substr($typed, 0, $at), mb_substr($typed, $at + 4)];
        }

        if (count($parts) !== 2) {
            return null;
        }

        [$first, $second] = array_map('trim', $parts);

        return $first === '' || $second === '' ? null : [$first, $second];
    }
}
