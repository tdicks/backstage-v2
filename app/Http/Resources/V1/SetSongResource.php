<?php

namespace App\Http\Resources\V1;

use App\Models\SetSong;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A song in a set, with its slots in order.
 *
 * @mixin SetSong
 */
class SetSongResource extends JsonResource
{
    /**
     * @return array{id: int, title: string, artist: string, slots: AnonymousResourceCollection<int, SlotResource>}
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'title' => $this->song->title,
            'artist' => $this->song->artist,
            'slots' => SlotResource::collection($this->slots),
        ];
    }
}
