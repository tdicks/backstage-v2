<?php

namespace App\Http\Resources\V1;

use App\Models\Part;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin User
 */
class MeResource extends JsonResource
{
    /**
     * @return array{id: int, name: string, email: string, is_admin: bool, is_guest: bool, parts: array<int, array{id: int, name: string}>}
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'email' => $this->email,
            'is_admin' => $this->is_admin,
            'is_guest' => false,
            'parts' => $this->resource->loadMissing('person')->person->parts()->orderBy('position')->get(['parts.id', 'parts.name'])->map(fn (Part $part): array => ['id' => $part->id, 'name' => $part->name])->all(),
        ];
    }
}
