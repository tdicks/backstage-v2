<?php

namespace App\Http\Resources\V1;

use App\Models\Song;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A song Search everything found: its artist, and where you're on it next.
 *
 * @mixin Song
 *
 * @property-read string|null $search_you_on
 */
class SearchSongResource extends JsonResource
{
    /**
     * @return array{id: int, title: string, artist: string, is_standard: bool, you_on: string|null}
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'title' => $this->title,
            'artist' => $this->artist,
            'is_standard' => (bool) $this->is_standard,
            'you_on' => $this->search_you_on,
        ];
    }
}
