<?php

namespace App\Http\Resources\V1;

use App\Models\Person;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A person as the sheet shows them. `kind` decides the chip: "you" (never your own name),
 * someone with an account, a guest, or a former member. `attendance` is their answer to
 * "Are you going?" for this jam, when the sheet loaded it, and `is_here` whether they've checked in.
 * `photo_url` is their photo, shown in place of their initials (agreed 2026-12-26).
 *
 * @mixin Person
 */
class PersonResource extends JsonResource
{
    /**
     * @return array{id: int, name: string, kind: 'you'|'someone'|'guest'|'former', photo_url: string|null, attendance: 'coming'|'maybe'|'not_coming'|null, is_here: bool}
     */
    public function toArray(Request $request): array
    {
        $kind = match (true) {
            $this->isAnonymised() => 'former',
            $this->id === $request->user()?->person?->id => 'you',
            $this->isGuest() => 'guest',
            default => 'someone',
        };

        return [
            'id' => $this->id,
            'name' => $this->displayName(),
            'kind' => $kind,
            'photo_url' => $kind === 'former' ? null : $this->photoUrl(),
            'attendance' => $this->relationLoaded('attendances') ? $this->attendances->first()?->status->value : null,
            'is_here' => $this->relationLoaded('attendances') && $this->attendances->first()?->checked_in_at !== null,
        ];
    }
}
