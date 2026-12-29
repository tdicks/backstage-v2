<?php

namespace App\Http\Resources\V1;

use App\Models\Part;
use App\Models\Person;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Someone in People: their face, name, what they play, and their few words (People's search looks
 * in those too, as v1's directory did).
 *
 * @mixin Person
 */
class DirectoryPersonResource extends JsonResource
{
    /**
     * @return array{id: int, name: string, is_you: bool, photo_url: string|null, bio: string|null, parts: list<string>}
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'is_you' => $this->id === $request->user()->person->id,
            // A test account hidden from lists: only admins get true, so they can tell (agreed 2026-12-28).
            'is_hidden' => $this->isHidden() && (bool) $request->user()?->is_admin,
            'photo_url' => $this->photoUrl(),
            'bio' => $this->bio,
            'parts' => $this->parts->map(fn (Part $part): string => $part->name)->values()->all(),
        ];
    }
}
