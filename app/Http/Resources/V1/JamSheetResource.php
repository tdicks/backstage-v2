<?php

namespace App\Http\Resources\V1;

use App\Enums\JamStatus;
use App\Models\Jam;
use App\Models\Set;
use App\Support\RunningOrder;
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
     * @return array{id: int, version: int, name: string, starts_on: string, start_time: string|null, venue: VenueResource|null, description: string|null, status: 'upcoming'|'in_session'|'finished', is_taking_names: bool, host: PersonResource|null, your_attendance: 'coming'|'maybe'|'not_coming'|null, abilities: array{set_attendance: bool, update: bool, delete: bool, start_set: bool, start_jam: bool, finish_jam: bool, move_on: bool, arrange: bool}, tonight: array{goes_live_at: string, now: array{set_id: int, set_song_id: int}|null, sets: list<array{set_id: int, state: 'on_now'|'to_come'|'played'|'skipped', place: int|null}>}|null, sets: AnonymousResourceCollection<int, SheetSetResource>}
     */
    public function toArray(Request $request): array
    {
        $personId = $request->user()?->person?->id;
        $gate = Gate::forUser($request->user());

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
                'start_jam' => $gate->allows('startJam', $this->resource),
                'finish_jam' => $gate->allows('finishJam', $this->resource),
                'move_on' => $gate->allows('moveOn', $this->resource),
                'arrange' => $gate->allows('arrange', $this->resource),
            ],
            'tonight' => $this->tonight(),
            'sets' => SheetSetResource::collection($this->sets),
        ];
    }

    /**
     * The night, on the jam's day and while it's in session: when it goes live by itself, the
     * song on now, and where each set stands in the running order.
     *
     * @return array{goes_live_at: string, now: array{set_id: int, set_song_id: int}|null, sets: list<array{set_id: int, state: 'on_now'|'to_come'|'played'|'skipped', place: int|null}>}|null
     */
    private function tonight(): ?array
    {
        $isTheDay = $this->status === JamStatus::Upcoming && RunningOrder::isTheDay($this->resource);

        if ($this->status !== JamStatus::InSession && ! $isTheDay) {
            return null;
        }

        $now = RunningOrder::now($this->resource);

        return [
            'goes_live_at' => RunningOrder::goesLiveAt($this->resource)->format('H:i'),
            'now' => $now === null ? null : ['set_id' => $now->set_id, 'set_song_id' => $now->id],
            'sets' => RunningOrder::tonight($this->resource),
        ];
    }
}
