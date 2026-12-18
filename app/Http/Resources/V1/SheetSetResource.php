<?php

namespace App\Http\Resources\V1;

use App\Models\Set;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A set on a jam's sheet: who runs it, whether it's taking names, and its songs.
 *
 * @mixin Set
 */
class SheetSetResource extends JsonResource
{
    /**
     * @return array{id: int, version: int, name: string, is_taking_names: bool, owner: PersonResource, songs: AnonymousResourceCollection<int, SetSongResource>}
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'version' => $this->version,
            'name' => $this->name,
            'is_taking_names' => $this->is_taking_names && $this->jam?->is_taking_names === true,
            'owner' => new PersonResource($this->owner),
            'songs' => SetSongResource::collection($this->setSongs),
        ];
    }
}
