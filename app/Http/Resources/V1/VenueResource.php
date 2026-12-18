<?php

namespace App\Http\Resources\V1;

use App\Models\Venue;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A venue, with a link that opens it in a maps app.
 *
 * @mixin Venue
 */
class VenueResource extends JsonResource
{
    /**
     * @return array{id: int, name: string, address: string|null, map_url: string}
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'address' => $this->address,
            'map_url' => $this->mapUrl(),
        ];
    }
}
