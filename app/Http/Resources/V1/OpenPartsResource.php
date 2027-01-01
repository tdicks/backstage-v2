<?php

namespace App\Http\Resources\V1;

use App\Models\Person;
use App\Models\Set;
use App\Models\Slot;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Gate;

/**
 * "Parts you could play" (agreed 2026-12-28, mock-up https://claude.ai/artifact/BjtoEmaR47L5eE58McgwNF):
 * one entry per set, so nobody shows twice, with everyone already on it and only the songs with
 * an open part you could take. `parts` feeds the pills: the parts you play first, then the rest,
 * each with the most open first.
 */
class OpenPartsResource extends JsonResource
{
    /**
     * @return array{parts: list<array{id: int, name: string, open: int, is_yours: bool}>, sets: list<array{id: int, name: string, run_by: PersonResource|null, jam: array{id: int, name: string, starts_on: string, day_word: 'tonight'|'today'}|null, people: list<PersonResource>, songs: list<array{id: int, title: string, artist: string, open: list<array{slot_id: int, version: int, part_id: int, part: string, short_part: string|null, interested: list<PersonResource>, show_interest: bool}>}>, more_songs: int}>}
     */
    public function toArray(Request $request): array
    {
        return [
            'parts' => $this->parts($this->resource['slots'], $this->resource['your_part_ids']),
            'sets' => self::setsFrom($this->resource['slots'], $request->user()?->person?->id),
        ];
    }

    /**
     * @param  Collection<int, Slot>  $slots
     * @param  list<int>  $yours
     * @return list<array{id: int, name: string, open: int, is_yours: bool}>
     */
    private function parts(Collection $slots, array $yours): array
    {
        return $slots
            ->groupBy('part_id')
            ->map(fn (Collection $open): array => [
                'id' => $open->first()->part->id,
                'name' => $open->first()->part->name,
                'open' => $open->count(),
                'is_yours' => in_array($open->first()->part_id, $yours, true),
                'position' => $open->first()->part->position,
            ])
            ->sortBy([['is_yours', 'desc'], ['open', 'desc'], ['position', 'asc']])
            ->map(fn (array $part): array => collect($part)->except('position')->all())
            ->values()
            ->all();
    }

    /**
     * One entry per set, its songs and open parts in the order the slots came. Home uses it too,
     * with only the first `$songsShown` songs and how many more there are.
     *
     * @param  Collection<int, Slot>  $slots
     * @param  array<int, string>|null  $reasons  why each song suits you, by set song id: each song gets `reason` when given
     * @return list<array{id: int, name: string, run_by: PersonResource|null, jam: array{id: int, name: string, starts_on: string, day_word: 'tonight'|'today'}|null, people: list<PersonResource>, songs: list<array{id: int, title: string, artist: string, reason?: string|null, open: list<array{slot_id: int, version: int, part_id: int, part: string, short_part: string|null, interested: list<PersonResource>, show_interest: bool}>}>, more_songs: int}>
     */
    public static function setsFrom(Collection $slots, ?int $me, ?int $songsShown = null, ?array $reasons = null): array
    {
        return $slots
            ->groupBy(fn (Slot $slot): int => $slot->setSong->set_id)
            ->map(function (Collection $open) use ($me, $songsShown, $reasons): array {
                /** @var Set $set */
                $set = $open->first()->setSong->set;

                return [
                    'id' => $set->id,
                    'name' => $set->name,
                    'run_by' => $set->owner === null ? null : new PersonResource($set->owner),
                    'jam' => $set->jam === null ? null : [
                        'id' => $set->jam->id,
                        'name' => $set->jam->name,
                        'starts_on' => $set->jam->starts_on->toDateString(),
                        'day_word' => $set->jam->dayWord(),
                    ],
                    'people' => PersonResource::collection(self::peopleOn($set, $me))->resolve(),
                    'songs' => $open
                        ->groupBy('set_song_id')
                        ->take($songsShown)
                        ->map(fn (Collection $songSlots): array => [
                            'id' => $songSlots->first()->setSong->id,
                            'title' => $songSlots->first()->setSong->song->title,
                            'artist' => $songSlots->first()->setSong->song->artist,
                            ...($reasons === null ? [] : ['reason' => $reasons[$songSlots->first()->set_song_id] ?? null]),
                            'open' => $songSlots->map(fn (Slot $slot): array => [
                                'slot_id' => $slot->id,
                                'version' => $slot->version,
                                'part_id' => $slot->part_id,
                                'part' => $slot->part->name,
                                'short_part' => $slot->part->short_name,
                                'interested' => PersonResource::collection($slot->interests->pluck('person'))->resolve(),
                                'show_interest' => Gate::allows('showInterest', $slot),
                            ])->values()->all(),
                        ])
                        ->values()
                        ->all(),
                    'more_songs' => $songsShown === null ? 0 : max(0, $open->unique('set_song_id')->count() - $songsShown),
                ];
            })
            ->values()
            ->all();
    }

    /**
     * Everyone already on the set, once each: whoever runs it, then the people on its songs in
     * order. Not you, and not former members.
     *
     * @return Collection<int, Person>
     */
    public static function peopleOn(Set $set, ?int $me): Collection
    {
        return collect([$set->owner])
            ->concat($set->setSongs->sortBy('position')->flatMap(fn ($setSong) => $setSong->slots->sortBy('position')->pluck('person')))
            ->filter(fn (?Person $person): bool => $person !== null && $person->id !== $me && ! $person->isAnonymised() && ! $person->isHiddenFrom(auth()->user()))
            ->unique('id')
            ->values();
    }
}
