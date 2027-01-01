<?php

namespace App\Support;

use App\Enums\AttendanceStatus;
use App\Enums\JamStatus;
use App\Http\Resources\V1\JamSheetResource;
use App\Http\Resources\V1\PersonResource;
use App\Models\Attendance;
use App\Models\Jam;
use App\Models\Person;
use App\Models\Set;
use App\Models\Slot;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Gate;

/**
 * What a jam card shows beyond the jam itself (agreed 2026-12-24, mock-up
 * https://claude.ai/artifact/JWv47dve8rUuyWF28mYwFs): who's going, and the songs you're on, under
 * their sets in running order. Only for jams still to come or on now; finished jams show neither.
 */
class JamCards
{
    /**
     * Sets `card_going` and `card_your_sets` on each jam that isn't finished, in a few queries for the whole list.
     *
     * @param  Collection<int, Jam>  $jams
     */
    public static function attach(Collection $jams, Person $person): void
    {
        $live = $jams->filter(fn (Jam $jam): bool => $jam->status !== JamStatus::Finished)->keyBy('id');

        if ($live->isEmpty()) {
            return;
        }

        $going = Attendance::query()
            ->whereIn('jam_id', $live->keys())
            ->where('status', AttendanceStatus::Coming)
            ->with('person')
            ->get()
            ->groupBy('jam_id');

        $places = collect();
        Set::query()
            ->whereIn('jam_id', $live->keys())
            ->get(['id', 'jam_id', 'running_order', 'position'])
            ->groupBy('jam_id')
            ->each(fn (Collection $sets) => $sets
                ->sortBy(fn (Set $set): array => [$set->running_order ?? PHP_INT_MAX, $set->position, $set->id])
                ->values()
                ->each(fn (Set $set, int $index) => $places->put($set->id, $index + 1)));

        $slots = Slot::query()
            ->where('person_id', $person->id)
            ->whereHas('setSong.set', fn ($set) => $set->whereIn('jam_id', $live->keys()))
            ->with(['part', 'setSong.song', 'setSong.set.owner'])
            ->get()
            ->groupBy(fn (Slot $slot): int => $slot->setSong->set->jam_id);

        foreach ($live as $jam) {
            $jam->setAttribute('card_going', JamSheetResource::goingFrom($going->get($jam->id, collect()), $person->id));
            $jam->setAttribute('card_your_sets', self::bySet($slots->get($jam->id, collect()), $places, $person, $jam->status === JamStatus::Upcoming && Gate::allows('aim', $jam)));
        }
    }

    /**
     * Your songs on one jam, grouped by set in running order, with your parts on each song.
     *
     * @param  Collection<int, Slot>  $slots
     * @param  Collection<int, int>  $places
     * @return list<array{id: int, name: string, run_by: string|null, place: int|null, songs: list<array{id: int, title: string, parts: list<string>}>}>
     */
    private static function bySet(Collection $slots, Collection $places, Person $person, bool $showsPlace): array
    {
        return $slots
            ->groupBy(fn (Slot $slot): int => $slot->setSong->set_id)
            ->sortBy(fn (Collection $setSlots, int $setId): int => $places->get($setId, PHP_INT_MAX))
            ->map(function (Collection $setSlots, int $setId) use ($places, $person, $showsPlace): array {
                $set = $setSlots->first()->setSong->set;

                return [
                    'id' => $setId,
                    'name' => $set->name,
                    'run_by' => $set->owner_person_id === $person->id ? null : $set->owner?->displayName(),
                    // "1st up" only before the night, and only for the host and admins: the order can change
                    // until the host starts a set, so members aren't told a place (user decision 2027-01-01).
                    'place' => $showsPlace ? $places->get($setId) : null,
                    'songs' => $setSlots
                        ->groupBy('set_song_id')
                        ->sortBy(fn (Collection $songSlots): int => $songSlots->first()->setSong->position)
                        ->map(fn (Collection $songSlots): array => [
                            'id' => $songSlots->first()->set_song_id,
                            'title' => $songSlots->first()->setSong->song->title,
                            'parts' => $songSlots->sortBy('position')->map(fn (Slot $slot): string => $slot->part->name)->values()->all(),
                        ])
                        ->values()
                        ->all(),
                ];
            })
            ->values()
            ->all();
    }

    /**
     * Who's going, as attached: null for a finished jam, or one this class hasn't seen.
     *
     * @return array{count: int, people: list<array{person: PersonResource, arriving_at: string|null}>}|null
     */
    public static function going(Jam $jam): ?array
    {
        return $jam->hasAttribute('card_going') ? $jam->getAttribute('card_going') : null;
    }

    /**
     * Your songs by set, as attached: none for a finished jam.
     *
     * @return list<array{id: int, name: string, run_by: string|null, place: int|null, songs: list<array{id: int, title: string, parts: list<string>}>}>
     */
    public static function yourSets(Jam $jam): array
    {
        return $jam->hasAttribute('card_your_sets') ? $jam->getAttribute('card_your_sets') : [];
    }
}
