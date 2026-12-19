<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\SearchRequest;
use App\Http\Resources\V1\ArtistSuggestionResource;
use App\Http\Resources\V1\DeezerSongResource;
use App\Models\Song;
use App\Support\Songbook\Deezer;
use App\Support\Songbook\SongNormaliser;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/**
 * Looking further than the songbook: songs and artists from Deezer. `meta.reachable` is false when
 * Deezer couldn't be reached, so the sheet can say why there's less.
 */
class SongLookupController extends Controller
{
    public function __construct(private Deezer $deezer, private SongNormaliser $normaliser) {}

    /**
     * Original recordings on Deezer matching what you typed, leaving out songs already in the songbook.
     */
    public function songs(SearchRequest $request): AnonymousResourceCollection
    {
        $found = $this->deezer->songs($request->search());
        $songs = collect($found ?? []);

        $inSongbook = Song::query()
            ->whereIn('normalised_title', $songs->map(fn (array $song): string => $this->normaliser->title($song['title']))->unique()->all())
            ->get(['normalised_title', 'normalised_artist'])
            ->map(fn (Song $song): string => $song->normalised_title.'|'.$song->normalised_artist);

        $new = $songs->reject(fn (array $song): bool => $inSongbook->contains($this->normaliser->title($song['title']).'|'.$this->normaliser->artist($song['artist'])));

        return DeezerSongResource::collection($new->values())->additional(['meta' => ['reachable' => $found !== null]]);
    }

    /**
     * Who a song could be by: artists in the songbook first, then Deezer's spellings.
     */
    public function artists(SearchRequest $request): AnonymousResourceCollection
    {
        $typed = $request->search();
        $normalised = $this->normaliser->artist($typed);

        /** @var list<string> $songbook */
        $songbook = $normalised === '' ? [] : Song::query()
            ->where('normalised_artist', 'like', "{$normalised}%")
            ->orderBy('artist')
            ->limit(5)
            ->distinct()
            ->pluck('artist')
            ->all();

        $deezer = $this->deezer->artists($typed);
        $known = array_map(fn (string $name): string => $this->normaliser->artist($name), $songbook);

        $artists = [
            ...array_map(fn (string $name): array => ['name' => $name, 'from' => 'songbook'], $songbook),
            ...array_map(
                fn (string $name): array => ['name' => $name, 'from' => 'deezer'],
                array_values(array_filter($deezer ?? [], fn (string $name): bool => ! in_array($this->normaliser->artist($name), $known, true))),
            ),
        ];

        return ArtistSuggestionResource::collection(array_slice($artists, 0, 6))->additional(['meta' => ['reachable' => $deezer !== null]]);
    }
}
