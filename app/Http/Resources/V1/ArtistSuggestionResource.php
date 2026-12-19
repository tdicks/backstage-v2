<?php

namespace App\Http\Resources\V1;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * An artist a song could be by: one already in the songbook, or Deezer's spelling of one.
 *
 * @property array{name: string, from: string} $resource
 */
class ArtistSuggestionResource extends JsonResource
{
    /**
     * @return array{name: string, from: 'songbook'|'deezer'}
     */
    public function toArray(Request $request): array
    {
        return [
            'name' => (string) $this->resource['name'],
            'from' => $this->resource['from'] === 'songbook' ? 'songbook' : 'deezer',
        ];
    }
}
