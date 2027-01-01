<?php

namespace App\Http\Resources\V1;

use App\Models\Person;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A member "Who's playing?" suggests, with a few words on why ("Played it in March"). `frees` is
 * the parts on this song they'd move off, because those clash ("lead guitar"), or null.
 * `is_interested`: they said "I'm interested" in this free part, so they're listed first, tagged.
 *
 * @property array{person: Person, reason: string, frees: string|null, is_interested: bool} $resource
 */
class QuickPickResource extends JsonResource
{
    /**
     * @return array{person: PersonResource, reason: string, frees: string|null, is_interested: bool}
     */
    public function toArray(Request $request): array
    {
        return [
            'person' => new PersonResource($this->resource['person']),
            'reason' => $this->resource['reason'],
            'frees' => $this->resource['frees'] === null ? null : (string) $this->resource['frees'],
            'is_interested' => (bool) ($this->resource['is_interested'] ?? false),
        ];
    }
}
