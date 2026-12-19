<?php

namespace App\Http\Resources\V1;

use App\Actions\Sets\AddSong;
use App\Models\Part;
use App\Models\Song;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A songbook song, with the parts it brings to a set.
 *
 * @mixin Song
 */
class SongResource extends JsonResource
{
    /**
     * @return array{id: int, title: string, artist: string, is_standard: bool, parts: list<string>}
     */
    public function toArray(Request $request): array
    {
        $parts = $this->usualParts->where('is_active', true);

        return [
            'id' => $this->id,
            'title' => $this->title,
            'artist' => $this->artist,
            'is_standard' => $this->is_standard,
            'parts' => ($parts->isNotEmpty() ? $parts : AddSong::defaultParts())->map(fn (Part $part): string => $part->name)->values()->all(),
        ];
    }
}
