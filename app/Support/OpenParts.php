<?php

namespace App\Support;

use App\Enums\AttendanceStatus;
use App\Enums\JamStatus;
use App\Models\Person;
use App\Models\Slot;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\Gate;

/**
 * "Parts you could play" (agreed 2026-12-28, mock-up https://claude.ai/artifact/BjtoEmaR47L5eE58McgwNF):
 * every open part you could sign up for, any part, on sets at jams still to come that are taking
 * names (not jams you've said you aren't going to), and on sets looking for performers. Home's
 * card and the page of its own both read it.
 */
class OpenParts
{
    /**
     * Open slots you could sign up for, soonest jam first in running order, then sets looking
     * for performers.
     *
     * @return Collection<int, Slot>
     */
    public function for(User $user, Person $person): Collection
    {
        return Slot::query()
            ->whereNull('person_id')
            // Not on a song you're already on (agreed 2026-12-28).
            ->whereDoesntHave('setSong.slots', fn (Builder $mine) => $mine->where('person_id', $person->id))
            ->whereHas('setSong.set', fn (Builder $set) => $set
                ->whereNull('played_at')
                ->where(fn (Builder $where) => $where
                    ->where(fn (Builder $onAJam) => $onAJam
                        ->where('is_taking_names', true)
                        ->whereHas('jam', fn (Builder $jam) => $jam
                            ->where('status', '!=', JamStatus::Finished)
                            ->where('is_taking_names', true)
                            ->where('starts_on', '>=', today()->toDateString())
                            ->whereDoesntHave('attendances', fn (Builder $attendance) => $attendance->where('person_id', $person->id)->where('status', AttendanceStatus::NotComing))))
                    ->orWhere(fn (Builder $looking) => $looking->whereNull('jam_id')->where('is_looking_for_performers', true))))
            ->with(['part', 'asks', 'interests.person', 'setSong.song', 'setSong.slots.part', 'setSong.slots.person', 'setSong.set.jam', 'setSong.set.owner', 'setSong.set.collaborators', 'setSong.set.setSongs.slots.person'])
            ->get()
            ->filter(fn (Slot $slot): bool => Gate::forUser($user)->inspect('signUp', $slot)->allowed())
            ->sortBy(fn (Slot $slot): array => [
                $slot->setSong->set->jam === null ? 1 : 0,
                $slot->setSong->set->jam?->starts_on->toDateString() ?? '',
                $slot->setSong->set->jam_id ?? 0,
                $slot->setSong->set->position,
                $slot->setSong->set->id,
                $slot->setSong->position,
                $slot->part->position,
                $slot->position,
            ])
            ->values();
    }
}
