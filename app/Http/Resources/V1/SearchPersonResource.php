<?php

namespace App\Http\Resources\V1;

use App\Models\Part;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A member Search everything found, with what they play and their sets coming up, for unfolding in
 * place until person cards arrive.
 *
 * @mixin Person
 *
 * @property-read Collection<int, Set> $search_sets
 */
class SearchPersonResource extends JsonResource
{
    /**
     * @return array{id: int, name: string, is_you: bool, parts: list<string>, sets: list<array{id: int, name: string, jam: string, starts_on: string, role: 'runs'|'helps'|'plays', parts: list<array{part: string, songs: int}>}>}
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'is_you' => $this->id === $request->user()->person->id,
            'parts' => $this->parts->map(fn (Part $part): string => $part->name)->values()->all(),
            'sets' => $this->search_sets->map(fn (Set $set): array => [
                'id' => $set->id,
                'name' => $set->name,
                'jam' => $set->jam->name,
                'starts_on' => $set->jam->starts_on->toDateString(),
                'role' => match (true) {
                    $set->owner_person_id === $this->id => 'runs',
                    $set->collaborators->contains('id', $this->id) => 'helps',
                    default => 'plays',
                },
                'parts' => $set->setSongs->flatMap(fn (SetSong $setSong) => $setSong->slots->where('person_id', $this->id)->map(fn (Slot $slot): string => $slot->part->name))
                    ->countBy()->map(fn (int $songs, string $part): array => ['part' => $part, 'songs' => $songs])->values()->all(),
            ])->values()->all(),
        ];
    }
}
