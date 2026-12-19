<?php

namespace App\Http\Resources\V1;

use App\Models\Part;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A part someone can play. Standard parts are the common ones, offered first.
 *
 * @mixin Part
 */
class PartResource extends JsonResource
{
    /**
     * @return array{id: int, name: string, is_standard: bool, players?: int}
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'is_standard' => $this->is_standard,
            'players' => $this->whenCounted('players'),
        ];
    }
}
