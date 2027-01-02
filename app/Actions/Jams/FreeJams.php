<?php

namespace App\Actions\Jams;

use App\Models\Jam;
use App\Models\Set;
use App\Models\User;
use App\Support\RunningOrder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

/**
 * Free jams the host adds to the running order (user decision 2027-01-02, mock-up
 * https://claude.ai/artifact/FhzqNMG2stYsT1C9d15KyX): a set with a name and a length and no songs,
 * for people who've sorted something out between themselves. It goes on stage with Start like any
 * set, and Finished records how long it really ran. Taking one out is deleting the set, with Undo.
 */
class FreeJams
{
    /**
     * Adds one at the end of the order, on any jam that isn't finished.
     *
     * @param  array{name: string, minutes: int, description: string|null, notes: string|null, players: list<array{person_id: int|null, name: string|null}>}  $details
     */
    public function add(User $user, Jam $jam, array $details): Set
    {
        Gate::forUser($user)->authorize('plan', $jam);

        $set = new Set;
        $set->forceFill([
            'jam_id' => $jam->id,
            'owner_person_id' => $user->person->id,
            'name' => $details['name'],
            'description' => $details['description'],
            'position' => (int) $jam->sets()->max('position') + 1,
            'free_jam_minutes' => $details['minutes'],
            'free_jam_notes' => $details['notes'],
            'is_taking_names' => false,
            'anyone_can_take' => false,
            'takes_song_asks' => false,
        ])->save();
        $this->putPlayers($set, $details['players']);

        return $set;
    }

    /**
     * Everything about it, changed from the run sheet, on stage too. Who's playing is replaced.
     *
     * @param  array{name: string, minutes: int, description: string|null, notes: string|null, players: list<array{person_id: int|null, name: string|null}>}  $details
     */
    public function update(User $user, Jam $jam, Set $set, array $details): Set
    {
        Gate::forUser($user)->authorize('plan', $jam);
        $set = $this->freeJamOn($jam, $set);
        $set->forceFill([
            'name' => $details['name'],
            'description' => $details['description'],
            'free_jam_minutes' => $details['minutes'],
            'free_jam_notes' => $details['notes'],
            'version' => $set->version + 1,
        ])->save();
        $this->putPlayers($set, $details['players']);

        return $set;
    }

    /** @param  list<array{person_id: int|null, name: string|null}>  $players */
    private function putPlayers(Set $set, array $players): void
    {
        DB::transaction(function () use ($set, $players): void {
            $set->freeJamPlayers()->delete();

            foreach (array_values($players) as $index => $player) {
                $set->freeJamPlayers()->make()->forceFill([
                    'person_id' => $player['person_id'],
                    'name' => $player['person_id'] === null ? $player['name'] : null,
                    'position' => $index + 1,
                ])->save();
            }
        });

        $set->unsetRelation('freeJamPlayers');
    }

    /** Takes one out of the order; Undo is restore. Not while it's on stage: Off stage or Finished first. */
    public function remove(User $user, Jam $jam, Set $set): void
    {
        Gate::forUser($user)->authorize('plan', $jam);
        $set = $this->freeJamOn($jam, $set);

        if (RunningOrder::onStage($jam)?->id === $set->id) {
            throw ValidationException::withMessages(['set' => "{$set->name} is on stage."]);
        }

        $set->delete();
    }

    public function restore(User $user, Jam $jam, Set $set): void
    {
        Gate::forUser($user)->authorize('plan', $jam);

        if ($set->jam_id !== $jam->id || ! $set->isFreeJam()) {
            throw ValidationException::withMessages(['set' => 'That isn’t a free jam on this jam.']);
        }

        $set->restore();
    }

    private function freeJamOn(Jam $jam, Set $set): Set
    {
        $set = RunningOrder::load($jam)->sets->firstWhere('id', $set->id);

        if ($set === null || ! $set->isFreeJam()) {
            throw ValidationException::withMessages(['set' => 'That isn’t a free jam on this jam.']);
        }

        return $set;
    }
}
