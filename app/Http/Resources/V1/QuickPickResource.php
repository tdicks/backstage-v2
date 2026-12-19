<?php

namespace App\Http\Resources\V1;

use App\Models\Person;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A member "Who's playing?" suggests, with a few words on why ("Played it in March").
 *
 * @property array{person: Person, reason: string} $resource
 */
class QuickPickResource extends JsonResource
{
    /**
     * @return array{person: PersonResource, reason: string}
     */
    public function toArray(Request $request): array
    {
        return [
            'person' => new PersonResource($this->resource['person']),
            'reason' => $this->resource['reason'],
        ];
    }
}
