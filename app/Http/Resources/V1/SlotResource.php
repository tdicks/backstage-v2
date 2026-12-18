<?php

namespace App\Http\Resources\V1;

use App\Models\Slot;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Gate;

/**
 * One part on a song and whose name is down. `abilities` says what the person looking can do.
 *
 * @mixin Slot
 */
class SlotResource extends JsonResource
{
    /**
     * @return array{id: int, version: int, part: array{id: int, name: string}, person: PersonResource|null, abilities: array{sign_up: bool, take_name_off: bool}}
     */
    public function toArray(Request $request): array
    {
        $gate = Gate::forUser($request->user());

        return [
            'id' => $this->id,
            'version' => $this->version,
            'part' => ['id' => $this->part->id, 'name' => $this->part->name],
            'person' => $this->person ? new PersonResource($this->person) : null,
            'abilities' => [
                'sign_up' => $gate->allows('signUp', $this->resource),
                'take_name_off' => $gate->allows('takeNameOff', $this->resource),
            ],
        ];
    }
}
