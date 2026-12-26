<?php

namespace App\Http\Resources\V1;

use App\Models\Part;
use App\Models\Person;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A member Search everything found, with what they play. The row opens their person card.
 *
 * @mixin Person
 */
class SearchPersonResource extends JsonResource
{
    /**
     * @return array{id: int, name: string, is_you: bool, photo_url: string|null, parts: list<string>}
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'is_you' => $this->id === $request->user()->person->id,
            'photo_url' => $this->photoUrl(),
            'parts' => $this->parts->map(fn (Part $part): string => $part->name)->values()->all(),
        ];
    }
}
