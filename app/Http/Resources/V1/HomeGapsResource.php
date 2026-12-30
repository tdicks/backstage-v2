<?php

namespace App\Http\Resources\V1;

use App\Models\Slot;
use App\Support\Home;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Collection;

/**
 * Home's "Parts you could play", grouped by set as on the page of their own (agreed 2026-12-28,
 * mock-up https://claude.ai/artifact/7BnZdKcrWbq5o2QXGaEwJq). `total` counts parts, for "All 9".
 */
class HomeGapsResource extends JsonResource
{
    /**
     * @param  Collection<int, Slot>  $slots
     * @param  array<int, string>  $reasons  why each song suits you, by set song id
     * @param  array<int, float>  $setScores  each set's best score, by set id: empty orders as usual
     */
    public function __construct(private Collection $slots, private ?int $nextJamId, private array $reasons = [], private array $setScores = [])
    {
        parent::__construct($slots);
    }

    /**
     * @return array{total: int, sets: list<array{id: int, name: string, run_by: PersonResource|null, jam: array{id: int, name: string, starts_on: string, day_word: 'tonight'|'today'}|null, people: list<PersonResource>, songs: list<array{id: int, title: string, artist: string, reason: string|null, open: list<array{slot_id: int, version: int, part_id: int, part: string, short_part: string|null}>}>, more_songs: int}>}
     */
    public function toArray(Request $request): array
    {
        return [
            'total' => $this->slots->count(),
            'sets' => $this->sets($this->slots, $this->nextJamId, $request->user()?->person?->id),
        ];
    }

    /**
     * Best for you first when there are scores; ties (and no scores) take the sets at your next jam first, most people first to fill the ones nearly there, then
     * later jams, then sets looking for performers; a couple of songs each.
     *
     * @param  Collection<int, Slot>  $slots
     * @return list<array{id: int, name: string, run_by: PersonResource|null, jam: array{id: int, name: string, starts_on: string, day_word: 'tonight'|'today'}|null, people: list<PersonResource>, songs: list<array{id: int, title: string, artist: string, reason: string|null, open: list<array{slot_id: int, version: int, part_id: int, part: string, short_part: string|null}>}>, more_songs: int}>
     */
    private function sets(Collection $slots, ?int $nextJamId, ?int $me): array
    {
        $bySet = $slots->groupBy(fn (Slot $slot): int => $slot->setSong->set_id);
        $isAtNextJam = fn (Collection $open): bool => $nextJamId !== null && $open->first()->setSong->set->jam_id === $nextJamId;
        $shown = $bySet->filter($isAtNextJam)
            ->sortByDesc(fn (Collection $open): int => OpenPartsResource::peopleOn($open->first()->setSong->set, $me)->count())
            ->concat($bySet->reject($isAtNextJam))
            // Best for you first (agreed 2026-12-30); a stable sort, so ties keep the order above.
            ->when($this->setScores !== [], fn (Collection $sets): Collection => $sets->sortByDesc(fn (Collection $open): float => $this->setScores[$open->first()->setSong->set_id] ?? 0))
            ->take(Home::GAP_SETS_SHOWN)
            ->flatten(1);

        return OpenPartsResource::setsFrom($shown, $me, Home::GAP_SONGS_SHOWN, $this->reasons);
    }
}
