<?php

namespace App\Support;

use App\Enums\JamStatus;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;

/**
 * The sets someone is on, for their person card (agreed 2026-12-26): the ones they run, help run or
 * play on. Only sets on a jam, which everyone can see; planned sets stay private.
 */
class PeopleSets
{
    /**
     * Their sets at jams still to come, soonest first, with the jam, collaborators and slots loaded.
     *
     * @return Collection<int, Set>
     */
    public function comingUp(Person $person): Collection
    {
        return $this->on($person)
            ->whereHas('jam', fn (Builder $jam) => $jam->where('status', '!=', JamStatus::Finished)->where('starts_on', '>=', today()->subDay()->toDateString()))
            ->with(['jam', 'collaborators', 'setSongs.slots.part'])
            ->get()
            ->sortBy(fn (Set $set): array => [$set->jam->starts_on->timestamp, $set->position])
            ->values();
    }

    /** "On 23 sets since joining": the sets they've been on at jams that have happened. */
    public function playedCount(Person $person): int
    {
        return $this->on($person)
            ->whereHas('jam', fn (Builder $jam) => $jam->where(fn (Builder $past) => $past
                ->where('status', JamStatus::Finished)
                ->orWhere(fn (Builder $before) => $before->where('status', '!=', JamStatus::InSession)->where('starts_on', '<', today()->toDateString()))))
            ->count();
    }

    /** What they do on a set, as the card says it: runs it, helps run it, or just plays. */
    public function role(Set $set, Person $person): string
    {
        return match (true) {
            $set->owner_person_id === $person->id => 'runs',
            $set->collaborators->contains('id', $person->id) => 'helps',
            default => 'plays',
        };
    }

    /**
     * Their parts on a set and on how many songs: "vocals on 4 songs".
     *
     * @return list<array{part: string, songs: int}>
     */
    public function parts(Set $set, Person $person): array
    {
        return $set->setSongs->flatMap(fn (SetSong $setSong) => $setSong->slots->where('person_id', $person->id)->map(fn ($slot): string => $slot->part->name))
            ->countBy()->map(fn (int $songs, string $part): array => ['part' => $part, 'songs' => $songs])->values()->all();
    }

    /**
     * @return Builder<Set>
     */
    private function on(Person $person): Builder
    {
        return Set::query()->ofSongs()->where(fn (Builder $query) => $query
            ->where('owner_person_id', $person->id)
            ->orWhereHas('collaborators', fn (Builder $helpers) => $helpers->whereKey($person->id))
            ->orWhereHas('setSongs.slots', fn (Builder $slots) => $slots->where('person_id', $person->id)));
    }
}
