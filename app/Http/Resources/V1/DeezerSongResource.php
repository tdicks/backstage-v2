<?php

namespace App\Http\Resources\V1;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A song found on Deezer that isn't in the songbook yet.
 *
 * @property array{deezer_id: string, title: string, artist: string, album: string, duration_seconds: int|null} $resource
 */
class DeezerSongResource extends JsonResource
{
    /**
     * @return array{deezer_id: string, title: string, artist: string, album: string, duration_seconds: int|null}
     */
    public function toArray(Request $request): array
    {
        return [
            'deezer_id' => (string) $this->resource['deezer_id'],
            'title' => (string) $this->resource['title'],
            'artist' => (string) $this->resource['artist'],
            'album' => (string) $this->resource['album'],
            'duration_seconds' => $this->resource['duration_seconds'] === null ? null : (int) $this->resource['duration_seconds'],
        ];
    }
}
