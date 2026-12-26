<?php

namespace App\Http\Resources\V1;

use App\Models\Jam;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A jam Search everything found: when and where.
 *
 * @mixin Jam
 */
class SearchJamResource extends JsonResource
{
    /**
     * @return array{id: int, name: string, starts_on: string, venue: string|null, status: 'upcoming'|'in_session'|'finished'}
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'starts_on' => $this->starts_on->toDateString(),
            'venue' => $this->venue?->name,
            'status' => $this->status->value,
        ];
    }
}
