<?php

namespace App\Http\Resources\V1;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Who an invite is from, for "Jo Bloggs invited you" on the join form.
 *
 * @mixin User
 */
class InviterResource extends JsonResource
{
    /**
     * @return array{name: string}
     */
    public function toArray(Request $request): array
    {
        return ['name' => (string) $this->resource->loadMissing('person')->person->displayName()];
    }
}
