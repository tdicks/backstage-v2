<?php

namespace App\Http\Resources\V1;

use App\Models\Attendance;
use App\Models\Jam;
use App\Models\Part;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Collection;

/**
 * Who's going to a jam, for the page "All N going ›" opens (agreed 2026-12-28, mock-up
 * https://claude.ai/artifact/XbaLSQaLkRvmsBgQqEHyU5).
 *
 * @mixin Jam
 */
class JamGoingResource extends JsonResource
{
    /**
     * @param  Collection<int, Attendance>  $going
     */
    public function __construct(Jam $jam, private Collection $going)
    {
        parent::__construct($jam);
    }

    /**
     * @return array{jam: array{id: int, name: string, starts_on: string}, people: list<array{person: PersonResource, parts: list<string>, arriving_at: string|null}>}
     */
    public function toArray(Request $request): array
    {
        return [
            'jam' => [
                'id' => $this->id,
                'name' => $this->name,
                'starts_on' => $this->starts_on->toDateString(),
            ],
            'people' => $this->going
                ->map(fn (Attendance $attendance): array => [
                    'person' => new PersonResource($attendance->person),
                    'parts' => $attendance->person->parts->map(fn (Part $part): string => $part->name)->values()->all(),
                    'arriving_at' => $attendance->arrivingAtForPeople(),
                ])
                ->values()
                ->all(),
        ];
    }
}
