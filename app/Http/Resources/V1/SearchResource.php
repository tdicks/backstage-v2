<?php

namespace App\Http\Resources\V1;

use App\Models\Jam;
use App\Models\Person;
use App\Models\Set;
use App\Models\Song;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * What "Search everything" found, each with the one line it shows elsewhere.
 *
 * @property array{order: list<'songs'|'people'|'sets'|'jams'>, songs: Collection<int, Song>, people: Collection<int, Person>, sets: Collection<int, Set>, jams: Collection<int, Jam>} $resource
 */
class SearchResource extends JsonResource
{
    /**
     * @return array{order: list<'songs'|'people'|'sets'|'jams'>, songs: AnonymousResourceCollection, people: AnonymousResourceCollection, sets: AnonymousResourceCollection, jams: AnonymousResourceCollection}
     */
    public function toArray(Request $request): array
    {
        return [
            // Spelled out so the generated types know the four kinds.
            'order' => collect($this->resource['order'])->map(fn (string $kind): string => match ($kind) {
                'songs' => 'songs',
                'people' => 'people',
                'sets' => 'sets',
                default => 'jams',
            })->values()->all(),
            'songs' => SearchSongResource::collection($this->resource['songs']),
            'people' => SearchPersonResource::collection($this->resource['people']),
            'sets' => SearchSetResource::collection($this->resource['sets']),
            'jams' => SearchJamResource::collection($this->resource['jams']),
        ];
    }
}
