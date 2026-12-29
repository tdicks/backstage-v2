<?php

namespace App\Http\Resources\V1;

use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Support\PeopleSets;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Who's playing in a set, for the page "All N playing ›" opens (agreed 2026-12-28, mock-up
 * https://claude.ai/artifact/XbaLSQaLkRvmsBgQqEHyU5). `role` is "runs" for whoever runs it and
 * "collaborator" for those helping, else null.
 *
 * @mixin Set
 */
class SetPlayingResource extends JsonResource
{
    /**
     * @return array{set: array{id: int, name: string}, songs_count: int, people: list<array{person: PersonResource, role: 'runs'|'collaborator'|null, parts: list<array{part: string, songs: int}>}>}
     */
    public function toArray(Request $request): array
    {
        $youId = $request->user()?->person?->id;
        $collaboratorIds = $this->collaborators->modelKeys();
        $sets = new PeopleSets;

        $people = collect([$this->owner])
            ->concat($this->collaborators)
            ->concat($this->setSongs->flatMap(fn (SetSong $setSong) => $setSong->slots->pluck('person')))
            ->filter(fn (?Person $person): bool => $person !== null && ! $person->isAnonymised() && ! $person->isHiddenFrom($request->user()))
            ->unique('id')
            ->sortBy(fn (Person $person): string => match (true) {
                $person->id === $this->owner_person_id => '0',
                $person->id === $youId => '1',
                default => '2'.mb_strtolower($person->name),
            })
            ->values();

        return [
            'set' => [
                'id' => $this->id,
                'name' => $this->name,
            ],
            'songs_count' => $this->setSongs->count(),
            'people' => $people
                ->map(fn (Person $person): array => [
                    'person' => new PersonResource($person),
                    'role' => match (true) {
                        $person->id === $this->owner_person_id => 'runs',
                        in_array($person->id, $collaboratorIds, true) => 'collaborator',
                        default => null,
                    },
                    'parts' => $sets->parts($this->resource, $person),
                ])
                ->values()
                ->all(),
        ];
    }
}
