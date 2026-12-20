<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\JamStatus;
use App\Http\Controllers\Controller;
use App\Http\Resources\V1\MySetResource;
use App\Models\Jam;
use App\Models\Set;
use App\Support\RunningOrder;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class MySetsController extends Controller
{
    /**
     * My sets: every set at a jam you run, help with or play in, as `tonight`, `coming_up` or
     * `past`. Tonight's come in running order, coming up soonest first, past latest first (the
     * last 50).
     */
    public function __invoke(Request $request): AnonymousResourceCollection
    {
        $personId = $request->user()->person->id;

        $sets = Set::query()
            ->whereHas('jam')
            ->where(fn (Builder $query) => $query
                ->where('owner_person_id', $personId)
                ->orWhereHas('collaborators', fn (Builder $helpers) => $helpers->whereKey($personId))
                ->orWhereHas('setSongs.slots', fn (Builder $slots) => $slots->where('person_id', $personId)))
            ->with(['jam', 'owner', 'collaborators', 'setSongs.song', 'setSongs.slots.part', 'setSongs.slots.asks'])
            ->get();

        $places = $sets->pluck('jam')->unique('id')
            ->filter(fn (Jam $jam): bool => self::when($jam) === 'tonight')
            ->reduce(fn (array $places, Jam $jam): array => $places + collect(RunningOrder::tonight(RunningOrder::load($jam)))->keyBy('set_id')->all(), []);

        $sets->each(fn (Set $set) => $set->setAttribute('my_sets_when', self::when($set->jam))->setAttribute('my_sets_place', $places[$set->id] ?? null));

        $order = fn (Set $set): array => match ($set->my_sets_when) {
            'tonight' => [0, $set->jam->starts_on->timestamp, $set->my_sets_place['place'] ?? 1000, $set->position],
            'coming_up' => [1, $set->jam->starts_on->timestamp, 0, $set->position],
            default => [2, -$set->jam->starts_on->timestamp, 0, $set->position],
        };
        $sorted = $sets->sortBy($order)->values();
        $past = $sorted->where('my_sets_when', 'past');

        return MySetResource::collection($sorted->where('my_sets_when', '!=', 'past')->concat($past->take(50))->values())
            ->additional(['meta' => ['past_count' => $past->count()]]);
    }

    /** @return 'tonight'|'coming_up'|'past' */
    private static function when(Jam $jam): string
    {
        return match (true) {
            $jam->status === JamStatus::InSession => 'tonight',
            $jam->status === JamStatus::Finished => 'past',
            RunningOrder::isTheDay($jam) => 'tonight',
            $jam->starts_on->isFuture() => 'coming_up',
            default => 'past',
        };
    }
}
