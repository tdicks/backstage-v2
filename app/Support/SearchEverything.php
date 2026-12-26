<?php

namespace App\Support;

use App\Enums\JamStatus;
use App\Models\Jam;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\Song;
use App\Support\Songbook\SongSearch;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;

/**
 * "Search everything" from Home (agreed 2026-12-26, mock-up https://claude.ai/artifact/B7v99jeczkwrtcT3T7dKTH):
 * songs, people, sets and jams matching what was typed, past and future, but only what the person
 * searching can already see. Each group is ordered best first, and the groups come in the order of
 * their best match, so "val" leads with Valerie and "crown" with the jams at The Crown.
 */
class SearchEverything
{
    /** The most of each kind a search returns; the layer shows three of each until a kind is chosen. */
    public const int LIMIT = 25;

    /** Ties between equally good groups go in this order. */
    private const array KINDS = ['songs', 'people', 'sets', 'jams'];

    public function __construct(private SongSearch $songSearch) {}

    /**
     * @return array{order: list<'songs'|'people'|'sets'|'jams'>, songs: Collection<int, Song>, people: Collection<int, Person>, sets: Collection<int, Set>, jams: Collection<int, Jam>}
     */
    public function find(string $typed, Person $viewer): array
    {
        $songs = $this->songSearch->find($typed, self::LIMIT);
        $youOn = $this->youOn($songs, $viewer);
        $songs->each(fn (Song $song) => $song->setAttribute('search_you_on', $youOn[$song->id] ?? null));
        $people = $this->people($typed);
        $sets = $this->sets($typed, $viewer);
        $jams = $this->jams($typed);

        $best = [
            'songs' => $this->bestOf($songs->map(fn (Song $song): string => $song->title.' '.$song->artist)->all(), $typed),
            'people' => $this->bestOf($people->pluck('name')->all(), $typed),
            'sets' => $this->bestOf($sets->pluck('name')->all(), $typed),
            'jams' => $this->bestOf($jams->map(fn (Jam $jam): string => $jam->name.' '.$jam->venue?->name)->all(), $typed),
        ];

        $order = collect(self::KINDS)->filter(fn (string $kind): bool => $best[$kind] !== null)
            ->sortBy(fn (string $kind): array => [$best[$kind], array_search($kind, self::KINDS, true)])
            ->values()->all();

        return [
            'order' => $order,
            'songs' => $songs,
            'people' => $people,
            'sets' => $sets,
            'jams' => $jams,
        ];
    }

    /**
     * Members whose name matches, with what they play and the sets they're on at jams still to come,
     * for unfolding in place until person cards arrive.
     *
     * @return Collection<int, Person>
     */
    private function people(string $typed): Collection
    {
        $like = $this->like($typed);

        $people = Person::query()
            ->whereHas('user', fn (Builder $users) => $users->notLockedOut())
            ->whereNull('anonymised_at')
            ->whereRaw('lower(name) like ?', [$like])
            ->with(['parts' => fn ($parts) => $parts->orderBy('position')])
            ->orderByRaw('case when lower(name) like ? then 0 else 1 end', [$this->startsWith($typed)])
            ->orderBy('name')
            ->limit(self::LIMIT)
            ->get();

        $comingUp = fn (Builder $jam) => $jam->where('status', '!=', JamStatus::Finished)->where('starts_on', '>=', today()->subDay()->toDateString());
        $ids = $people->modelKeys();

        $sets = Set::query()
            ->whereHas('jam', $comingUp)
            ->where(fn (Builder $query) => $query
                ->whereIn('owner_person_id', $ids)
                ->orWhereHas('collaborators', fn (Builder $helpers) => $helpers->whereIn('people.id', $ids))
                ->orWhereHas('setSongs.slots', fn (Builder $slots) => $slots->whereIn('person_id', $ids)))
            ->with(['jam', 'collaborators', 'setSongs.slots.part'])
            ->get()
            ->sortBy(fn (Set $set): array => [$set->jam->starts_on->timestamp, $set->position])
            ->values();

        return $people->each(fn (Person $person) => $person->setAttribute('search_sets', $sets->filter(fn (Set $set): bool => $set->owner_person_id === $person->id
            || $set->collaborators->contains('id', $person->id)
            || $set->setSongs->contains(fn (SetSong $setSong): bool => $setSong->slots->contains('person_id', $person->id)))->values()));
    }

    /**
     * Sets by name or by who runs them: every set on a jam, planned sets looking for performers, and
     * your own planned sets (the same ones the set page lets you see). Coming up first, then planned,
     * then past, latest first.
     *
     * @return Collection<int, Set>
     */
    private function sets(string $typed, Person $viewer): Collection
    {
        $like = $this->like($typed);

        return Set::query()
            ->where(fn (Builder $query) => $query->whereRaw('lower(sets.name) like ?', [$like])
                ->orWhereHas('owner', fn (Builder $owner) => $owner->whereNull('anonymised_at')->whereRaw('lower(name) like ?', [$like])))
            ->where(fn (Builder $visible) => $visible
                ->whereHas('jam')
                ->orWhere(fn (Builder $planned) => $planned->whereNull('jam_id')->where(fn (Builder $seen) => $seen
                    ->where('is_looking_for_performers', true)
                    ->orWhere('owner_person_id', $viewer->id)
                    ->orWhereHas('collaborators', fn (Builder $helpers) => $helpers->whereKey($viewer->id))
                    ->orWhereHas('setSongs.slots', fn (Builder $slots) => $slots->where('person_id', $viewer->id))
                    ->orWhereHas('setSongs.slots.asks', fn (Builder $asks) => $asks->where('person_id', $viewer->id)))))
            ->with(['jam.venue', 'owner', 'setSongs.slots.asks'])
            ->get()
            ->sortBy(fn (Set $set): array => [
                $this->startsWithMatch($set->name, $typed) ? 0 : 1,
                match (true) {
                    $set->jam === null => 1,
                    $this->isPast($set->jam) => 2,
                    default => 0,
                },
                $set->jam === null ? 0 : ($this->isPast($set->jam) ? -$set->jam->starts_on->timestamp : $set->jam->starts_on->timestamp),
                $set->name,
            ])
            ->take(self::LIMIT)
            ->values();
    }

    /**
     * Jams by name or venue: coming up soonest first, then past ones, latest first.
     *
     * @return Collection<int, Jam>
     */
    private function jams(string $typed): Collection
    {
        $like = $this->like($typed);

        return Jam::query()
            ->where(fn (Builder $query) => $query->whereRaw('lower(jams.name) like ?', [$like])
                ->orWhereHas('venue', fn (Builder $venue) => $venue->whereRaw('lower(name) like ?', [$like])))
            ->with('venue')
            ->get()
            ->sortBy(fn (Jam $jam): array => [
                $this->startsWithMatch($jam->name, $typed) || $this->startsWithMatch((string) $jam->venue?->name, $typed) ? 0 : 1,
                $this->isPast($jam) ? 1 : 0,
                $this->isPast($jam) ? -$jam->starts_on->timestamp : $jam->starts_on->timestamp,
            ])
            ->take(self::LIMIT)
            ->values();
    }

    /**
     * For each song found, the jam (or planned set) where you're down to play it next.
     *
     * @param  Collection<int, Song>  $songs
     * @return array<int, string>
     */
    private function youOn(Collection $songs, Person $viewer): array
    {
        return Slot::query()
            ->where('person_id', $viewer->id)
            ->whereHas('setSong', fn (Builder $setSong) => $setSong->whereIn('song_id', $songs->modelKeys())->whereNull('played_at')
                ->whereHas('set', fn (Builder $set) => $set->whereNull('jam_id')->orWhereHas('jam', fn (Builder $jam) => $jam->where('status', '!=', JamStatus::Finished))))
            ->with('setSong.set.jam')
            ->get()
            ->sortBy(fn (Slot $slot): int => $slot->setSong->set->jam?->starts_on->timestamp ?? PHP_INT_MAX)
            ->reduce(fn (array $on, Slot $slot): array => $on + [$slot->setSong->song_id => $slot->setSong->set->jam?->name ?? $slot->setSong->set->name], []);
    }

    private function isPast(Jam $jam): bool
    {
        return $jam->status === JamStatus::Finished || ($jam->status !== JamStatus::InSession && $jam->starts_on->lt(today()));
    }

    /**
     * How well the best of a group's names matches: 0 starts with it, 1 a word starts with it, 2
     * contains it somewhere. Null for an empty group.
     *
     * @param  list<string>  $names
     */
    private function bestOf(array $names, string $typed): ?int
    {
        $needle = mb_strtolower(trim($typed));

        return collect($names)->map(fn (string $name): int => match (true) {
            str_starts_with(mb_strtolower($name), $needle) => 0,
            preg_match('/\b'.preg_quote($needle, '/').'/u', mb_strtolower($name)) === 1 => 1,
            default => 2,
        })->min();
    }

    private function startsWithMatch(string $name, string $typed): bool
    {
        return str_starts_with(mb_strtolower($name), mb_strtolower(trim($typed)));
    }

    private function like(string $typed): string
    {
        return '%'.$this->escaped($typed).'%';
    }

    private function startsWith(string $typed): string
    {
        return $this->escaped($typed).'%';
    }

    private function escaped(string $typed): string
    {
        return str_replace(['\\', '%', '_'], ['\\\\', '\%', '\_'], mb_strtolower(trim($typed)));
    }
}
