<?php

namespace App\Http\Resources\V1;

use App\Enums\JamStatus;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Support\RunningOrder;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A set Search everything found: who runs it, its jam (if any) and its open parts.
 *
 * @mixin Set
 */
class SearchSetResource extends JsonResource
{
    /**
     * @return array{id: int, name: string, run_by: string|null, is_yours: bool, jam: array{id: int, name: string, starts_on: string, day_word: 'tonight'|'today'}|null, when: 'coming_up'|'tonight'|'past'|'planned'|'looking', open_parts: int}
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'run_by' => $this->owner?->displayName(),
            'is_yours' => $this->owner_person_id === $request->user()->person->id,
            'jam' => $this->jam === null ? null : ['id' => $this->jam->id, 'name' => $this->jam->name, 'starts_on' => $this->jam->starts_on->toDateString(), 'day_word' => $this->jam->dayWord()],
            'when' => $this->whenItIs(),
            'open_parts' => (int) $this->setSongs->whereNull('played_at')->sum(fn (SetSong $setSong): int => $setSong->slots->filter(fn (Slot $slot): bool => $slot->person_id === null && $slot->asks->isEmpty())->count()),
        ];
    }

    /** @return 'coming_up'|'tonight'|'past'|'planned'|'looking' */
    private function whenItIs(): string
    {
        $jam = $this->jam;

        return match (true) {
            $jam === null => $this->is_looking_for_performers ? 'looking' : 'planned',
            $jam->status === JamStatus::InSession, $jam->status !== JamStatus::Finished && RunningOrder::isTheDay($jam) => 'tonight',
            $jam->status === JamStatus::Finished || $jam->starts_on->lt(today()) => 'past',
            default => 'coming_up',
        };
    }
}
