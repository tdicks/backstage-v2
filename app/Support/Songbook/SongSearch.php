<?php

namespace App\Support\Songbook;

use App\Models\Song;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;

/**
 * Finds songbook songs from what someone typed, compared through the normaliser so spelling,
 * accents and a leading "The" don't matter. Standards come first, then titles that start with it.
 */
class SongSearch
{
    public function __construct(private SongNormaliser $normaliser) {}

    /**
     * @return Collection<int, Song>
     */
    public function find(string $typed, int $limit = 8): Collection
    {
        $title = $this->normaliser->title($typed);
        $artist = $this->normaliser->artist($typed);

        if ($title === '' && $artist === '') {
            return new Collection;
        }

        return Song::query()
            ->with('usualParts')
            ->where(fn (Builder $query) => $query
                ->where('normalised_title', 'like', "%{$title}%")
                ->orWhere('normalised_artist', 'like', "%{$artist}%"))
            ->orderByDesc('is_standard')
            ->orderByRaw('case when normalised_title like ? then 0 else 1 end', ["{$title}%"])
            ->orderBy('title')
            ->limit($limit)
            ->get();
    }
}
