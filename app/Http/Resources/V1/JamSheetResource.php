<?php

namespace App\Http\Resources\V1;

use App\Models\Jam;
use App\Models\Set;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Gate;

/**
 * A jam's sheet: when and where it is, who's hosting, your answer to "Are you going?", and its sets.
 *
 * @mixin Jam
 */
class JamSheetResource extends JsonResource
{
    /**
     * @return array{id: int, version: int, name: string, starts_on: string, start_time: string|null, venue: VenueResource|null, description: string|null, status: 'upcoming'|'in_session'|'finished', is_taking_names: bool, host: PersonResource|null, your_attendance: 'coming'|'maybe'|'not_coming'|null, abilities: array{set_attendance: bool, update: bool, delete: bool, start_set: bool}, sets: AnonymousResourceCollection<int, SheetSetResource>}
     */
    public function toArray(Request $request): array
    {
        $personId = $request->user()?->person?->id;

        return [
            'id' => $this->id,
            'version' => $this->version,
            'name' => $this->name,
            'starts_on' => $this->starts_on->toDateString(),
            'start_time' => $this->startTimeForPeople(),
            'venue' => $this->venue ? new VenueResource($this->venue) : null,
            'description' => $this->description,
            'status' => $this->status->value,
            'is_taking_names' => $this->is_taking_names,
            'host' => $this->host ? new PersonResource($this->host) : null,
            'your_attendance' => $this->attendances->firstWhere('person_id', $personId)?->status->value,
            'abilities' => [
                'set_attendance' => Gate::forUser($request->user())->allows('setAttendance', $this->resource),
                'update' => Gate::forUser($request->user())->allows('update', $this->resource),
                'delete' => Gate::forUser($request->user())->allows('delete', $this->resource),
                'start_set' => Gate::forUser($request->user())->allows('start', [Set::class, $this->resource]),
            ],
            'sets' => SheetSetResource::collection($this->sets),
        ];
    }
}
