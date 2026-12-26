<?php

namespace App\Http\Resources\V1;

use App\Models\Part;
use App\Models\Person;
use App\Models\Set;
use App\Support\PeopleSets;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A person's card (agreed 2026-12-26, mock-up https://claude.ai/artifact/KHCwie6bJ2bzaBzBHnXFWX):
 * their photo, what they play, a few words, the sets they're on that are coming up, and how many
 * sets they've been on.
 *
 * @mixin Person
 */
class PersonCardResource extends JsonResource
{
    /**
     * @return array{id: int, name: string, is_you: bool, is_guest: bool, photo_url: string|null, bio: string|null, parts: list<string>, sets: list<array{id: int, name: string, jam: string, starts_on: string, role: 'runs'|'helps'|'plays', parts: list<array{part: string, songs: int}>}>, sets_played: int}
     */
    public function toArray(Request $request): array
    {
        $sets = new PeopleSets;

        return [
            'id' => $this->id,
            'name' => $this->name,
            'is_you' => $this->id === $request->user()->person->id,
            'is_guest' => $this->isGuest(),
            'photo_url' => $this->photoUrl(),
            'bio' => $this->bio,
            'parts' => $this->parts->map(fn (Part $part): string => $part->name)->values()->all(),
            'sets' => $sets->comingUp($this->resource)->map(fn (Set $set): array => [
                'id' => $set->id,
                'name' => $set->name,
                'jam' => $set->jam->name,
                'starts_on' => $set->jam->starts_on->toDateString(),
                'role' => $sets->role($set, $this->resource),
                'parts' => $sets->parts($set, $this->resource),
            ])->values()->all(),
            'sets_played' => $sets->playedCount($this->resource),
        ];
    }
}
