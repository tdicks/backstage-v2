<?php

namespace App\Http\Resources\V1;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A part you're down for at your next jam.
 *
 * @property array{slot_id: int, part: string, song: string, set_id: int, set: string, is_your_set: bool} $resource
 */
class YourPartResource extends JsonResource
{
    /**
     * @return array{slot_id: int, part: string, song: string, set_id: int, set: string, is_your_set: bool}
     */
    public function toArray(Request $request): array
    {
        return [
            'slot_id' => (int) $this->resource['slot_id'],
            'part' => (string) $this->resource['part'],
            'song' => (string) $this->resource['song'],
            'set_id' => (int) $this->resource['set_id'],
            'set' => (string) $this->resource['set'],
            'is_your_set' => (bool) $this->resource['is_your_set'],
        ];
    }
}
