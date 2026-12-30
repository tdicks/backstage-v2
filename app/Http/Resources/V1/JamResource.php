<?php

namespace App\Http\Resources\V1;

use App\Models\Jam;
use App\Models\Set;
use App\Support\JamCards;
use App\Support\RunningOrder;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A jam in the Jams list, with what's in it for the person looking.
 *
 * @mixin Jam
 */
class JamResource extends JsonResource
{
    /**
     * @return array{id: int, name: string, starts_on: string, start_time: string|null, day_word: 'tonight'|'today', end_time: string|null, venue_name: string|null, status: 'upcoming'|'in_session'|'finished', is_taking_names: bool, sets_count: int, played_songs_count: int, featured_sets: list<string>, your_song_count: int, your_played_song_count: int, your_attendance: 'coming'|'maybe'|'not_coming'|null, your_arriving_at: string|null, is_here: bool, can_check_in: bool, going: array{count: int, people: list<array{person: PersonResource, arriving_at: string|null}>}|null, your_sets: list<array{id: int, name: string, run_by: string|null, place: int|null, songs: list<array{id: int, title: string, parts: list<string>}>}>}
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'starts_on' => $this->starts_on->toDateString(),
            'start_time' => $this->startTimeForPeople(),
            'day_word' => $this->dayWord(),
            'end_time' => $this->endTimeForPeople(),
            'venue_name' => $this->venue?->name,
            'status' => $this->status->value,
            'is_taking_names' => $this->is_taking_names,
            'sets_count' => (int) $this->sets_count,
            'played_songs_count' => (int) $this->played_songs_count,
            'featured_sets' => $this->featuredSets->map(fn (Set $set): string => $set->name)->values()->all(),
            'your_song_count' => (int) $this->your_song_count,
            'your_played_song_count' => (int) ($this->your_played_song_count ?? 0),
            'your_attendance' => $this->attendances->first()?->status->value,
            'your_arriving_at' => $this->attendances->first()?->arrivingAtForPeople(),
            'is_here' => $this->attendances->first()?->checked_in_at !== null,
            'can_check_in' => RunningOrder::isCheckInOpen($this->resource),
            // From JamCards: who's going and your songs by set, for jams not yet finished.
            'going' => JamCards::going($this->resource),
            'your_sets' => JamCards::yourSets($this->resource),
            /** Why the jam was found when searching, if not by its name: "song: Superstition (Stevie Wonder)". */
            'found_by' => isset($this->resource->getAttributes()['found_by']) ? (string) $this->resource->getAttributes()['found_by'] : null,
        ];
    }
}
