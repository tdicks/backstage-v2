<?php

namespace App\Http\Resources\V1;

use App\Models\Display;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A display a jam can be shown on, by name. Its address isn't sent: admins copy it in the back office.
 *
 * @mixin Display
 */
class DisplayResource extends JsonResource
{
    /**
     * @return array{id: int, name: string}
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
        ];
    }
}
