<?php

namespace App\Http\Resources\V1;

use App\Models\Slot;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * An open part you play that you could put your name in now.
 *
 * @mixin Slot
 */
class GapResource extends JsonResource
{
    /**
     * @return array{slot_id: int, version: int, part: string, song: string, set_id: int, set: string, jam_id: int, jam: string, starts_on: string}
     */
    public function toArray(Request $request): array
    {
        $set = $this->setSong->set;

        return [
            'slot_id' => $this->id,
            'version' => $this->version,
            'part' => $this->part->name,
            'song' => $this->setSong->song->title,
            'set_id' => $set->id,
            'set' => $set->name,
            'jam_id' => (int) $set->jam_id,
            'jam' => (string) $set->jam?->name,
            'starts_on' => (string) $set->jam?->starts_on->toDateString(),
        ];
    }
}
