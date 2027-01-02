<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\JamStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\SetsRequest;
use App\Http\Resources\V1\MySetResource;
use App\Models\Jam;
use App\Models\Set;
use App\Support\RunningOrder;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class SetsController extends Controller
{
    /** How many past sets the Past filter lists; the rest are a count. */
    private const int PAST_LIMIT = 50;

    /**
     * The Sets page (agreed 2026-12-21, mock-up https://claude.ai/artifact/XSSBrLWu9SbbN2Cc115CuP).
     * `yours`: sets you run, help with or play in tonight and coming up, then your planned sets.
     * `planned`: your planned sets (no jam yet), which only the people on them see. `everyone`: every
     * set tonight and coming up, then planned sets looking for performers (anyone's, agreed
     * 2026-12-26, `when` is `looking`), then your other planned sets. `past`: every set at an earlier jam, latest
     * first. `search` matches the set's name, its songs and who runs it. Each set says `when` it is:
     * `tonight`, `coming_up`, `looking`, `planned` or `past`.
     */
    public function __invoke(SetsRequest $request): AnonymousResourceCollection
    {
        $personId = $request->user()->person->id;
        $filter = $request->filter();
        $search = $request->search();

        $yours = fn (Builder $query) => $query
            ->where('owner_person_id', $personId)
            ->orWhereHas('collaborators', fn (Builder $helpers) => $helpers->whereKey($personId))
            ->orWhereHas('setSongs.slots', fn (Builder $slots) => $slots->where('person_id', $personId));

        // A planned set is also yours to see once you're asked to play on it, or you said you're
        // interested in a part on it (it stays in view after it stops looking for performers).
        $involved = fn (Builder $query) => $query
            ->where($yours)
            ->orWhereHas('setSongs.slots.asks', fn (Builder $asks) => $asks->where('person_id', $personId))
            ->orWhereHas('setSongs.slots.interests', fn (Builder $interests) => $interests->where('person_id', $personId));

        $planned = $filter === 'past' ? new Collection : $this->matching(Set::query()->whereNull('jam_id')->where($involved), $search);
        $looking = $filter === 'everyone'
            ? $this->matching(Set::query()->whereNull('jam_id')->where('is_looking_for_performers', true), $search)
            : new Collection;
        $planned = $planned->reject(fn (Set $set): bool => $looking->contains('id', $set->id))->values();
        $onJams = $filter === 'planned' ? new Collection : $this->matching(
            Set::query()->ofSongs()->whereNotNull('jam_id')->whereHas('jam')->when($filter === 'yours', fn (Builder $query) => $query->where($yours)),
            $search,
        );

        $places = $onJams->pluck('jam')->unique('id')
            ->filter(fn (Jam $jam): bool => self::when($jam) === 'tonight')
            ->reduce(fn (array $places, Jam $jam): array => $places + collect(RunningOrder::tonight(RunningOrder::load($jam)))->keyBy('set_id')->all(), []);

        $onJams->each(fn (Set $set) => $set->setAttribute('my_sets_when', self::when($set->jam))->setAttribute('my_sets_place', $places[$set->id] ?? null));
        $planned->each(fn (Set $set) => $set->setAttribute('my_sets_when', 'planned')->setAttribute('my_sets_place', null));
        $looking->each(fn (Set $set) => $set->setAttribute('my_sets_when', 'looking')->setAttribute('my_sets_place', null));

        $order = fn (Set $set): array => match ($set->my_sets_when) {
            'tonight' => [0, $set->jam->starts_on->timestamp, $set->my_sets_place['place'] ?? 1000, $set->position],
            'coming_up' => [1, $set->jam->starts_on->timestamp, 0, $set->position],
            default => [2, -$set->jam->starts_on->timestamp, 0, $set->position],
        };

        $current = $onJams->where('my_sets_when', '!=', 'past')->sortBy($order)->values();
        $past = $onJams->where('my_sets_when', 'past')->sortBy($order)->values();
        $plannedNewestFirst = $planned->sortByDesc('updated_at')->values();

        $sets = $filter === 'past' ? $past->take(self::PAST_LIMIT) : $current->concat($looking->sortByDesc('updated_at')->values())->concat($plannedNewestFirst);
        $plannedCount = $filter === 'past'
            ? Set::query()->whereNull('jam_id')->where($involved)->count()
            : $plannedNewestFirst->count();

        // Under Yours, how many current sets are other people's, for "3 more by others" (agreed 2026-12-26).
        $othersCount = $filter === 'yours' && $search === ''
            ? Set::query()->ofSongs()->whereHas('jam', fn (Builder $jam) => $jam->where('status', '!=', JamStatus::Finished)->where('starts_on', '>=', today()->toDateString()))
                ->whereNot($yours)->count()
                + Set::query()->whereNull('jam_id')->where('is_looking_for_performers', true)->whereNot($involved)->count()
            : 0;

        return MySetResource::collection($sets->values())
            ->additional(['meta' => ['past_count' => $past->count(), 'planned_count' => $plannedCount, 'others_count' => $othersCount]]);
    }

    /**
     * @param  Builder<Set>  $query
     * @return Collection<int, Set>
     */
    private function matching(Builder $query, string $search): Collection
    {
        $like = '%'.mb_strtolower($search).'%';

        return $query
            ->when($search !== '', fn (Builder $query) => $query->where(fn (Builder $matches) => $matches
                ->whereRaw('lower(sets.name) like ?', [$like])
                ->orWhereHas('owner', fn (Builder $owner) => $owner->whereRaw('lower(name) like ?', [$like]))
                ->orWhereHas('setSongs.song', fn (Builder $song) => $song->whereRaw('lower(title) like ?', [$like])->orWhereRaw('lower(artist) like ?', [$like]))))
            ->with(['jam', 'owner', 'collaborators', 'setSongs.song', 'setSongs.slots.part', 'setSongs.slots.asks', 'setSongs.slots.interests.person'])
            ->get();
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
