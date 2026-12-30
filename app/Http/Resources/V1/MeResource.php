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
     * @return array{id: int, name: string, email: string, pending_email: string|null, email_confirmed: bool, confirm_by: string|null, locked: bool, invited: bool, has_password: bool, can_invite: bool, is_admin: bool, is_guest: bool, person_id: int, bio: string|null, photo_url: string|null, show_in_people: bool, parts: array<int, array{id: int, name: string}>, tips: bool|null, tips_seen: array<int, string>, suggestions: bool}
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'email' => $this->email,
            'pending_email' => $this->pending_email,
            'email_confirmed' => $this->resource->isConfirmed(),
            'confirm_by' => $this->resource->mustConfirmBy()?->toIso8601String(),
            'locked' => $this->resource->isLockedOut(),
            'invited' => $this->invited_by_user_id !== null,
            'has_password' => $this->resource->hasPassword(),
            'can_invite' => $this->resource->canInvite(),
            'is_admin' => $this->is_admin,
            'is_guest' => false,
            'person_id' => $this->resource->loadMissing('person')->person->id,
            'bio' => $this->resource->person->bio,
            'photo_url' => $this->resource->person->photoUrl(),
            'show_in_people' => $this->resource->person->show_in_people,
            'parts' => $this->resource->loadMissing('person')->person->parts()->orderBy('position')->get(['parts.id', 'parts.name'])->map(fn (Part $part): array => ['id' => $part->id, 'name' => $part->name])->all(),
            'tips' => $this->tips,
            'tips_seen' => array_values($this->tips_seen ?? []),
            'suggestions' => (bool) $this->suggestions,
        ];
    }
}
