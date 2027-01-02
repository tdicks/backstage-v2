<?php

namespace App\Http\Resources\V1;

use App\Models\FreeJamPlayer;
use App\Models\Set;
use App\Policies\SetPolicy;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Gate;

/**
 * A set on a jam's sheet: who runs it (its owner and helpers), whether its sign-ups are open, what the
 * person looking can do with it, and its songs. `is_taking_names` combines the set and its jam;
 * `is_taking_names_on_set` is the set's own switch. A featured set shows first in the jam's list
 * of sets, without moving in the running order. `edit_as` says the person looking is the jam's
 * host or an admin who can change this set without running it: the app hides those controls
 * until they tap Edit.
 *
 * @mixin Set
 */
class SheetSetResource extends JsonResource
{
    /**
     * @return array{id: int, version: int, name: string, description: string|null, is_featured: bool, mark: 'played'|'skipped'|null, free_jam: array{minutes: int, ran_minutes: int|null, notes: string|null, players: list<array{person: PersonResource|null, name: string}>}|null, aimed_at: string|null, is_taking_names: bool, is_taking_names_on_set: bool, is_looking_for_performers: bool, owner: PersonResource, helpers: AnonymousResourceCollection<int, PersonResource>, abilities: array{manage: bool, rename: bool, manage_helpers: bool, hand_over: bool, leave: bool, tick_off: bool, ask_to_play: bool, reset_played: bool, put_on_jam: bool, take_off_jam: bool, feature: bool, aim: bool, look_for_performers: bool}, is_planned: bool, jam_id: int|null, edit_as: 'host'|'admin'|null, songs: AnonymousResourceCollection<int, SetSongResource>}
     */
    public function toArray(Request $request): array
    {
        $gate = Gate::forUser($request->user());

        return [
            'id' => $this->id,
            'version' => $this->version,
            'name' => $this->name,
            'description' => $this->description,
            'is_featured' => $this->is_featured,
            // The host and admins only: an aim is part of the running order, which members don't see (user decision 2027-01-01).
            // The set's own mark, whatever its songs say: Finished or Skip can mark it with none ticked.
            'mark' => $this->skipped_at !== null ? 'skipped' : ($this->played_at !== null ? 'played' : null),
            // A free jam (user decision 2027-01-02): its length, once finished how long it ran, who's
            // playing (a person, or a written-in name with no person), and notes for the host and admins only.
            'free_jam' => ! $this->isFreeJam() ? null : [
                'minutes' => (int) $this->free_jam_minutes,
                'ran_minutes' => $this->ranMinutes(),
                'notes' => $this->jam !== null && $gate->allows('plan', $this->jam) ? $this->free_jam_notes : null,
                'players' => $this->freeJamPlayers->map(fn (FreeJamPlayer $player): array => [
                    'person' => $player->person === null ? null : new PersonResource($player->person),
                    'name' => $player->displayName(),
                ])->values()->all(),
            ],
            'aimed_at' => $this->aimed_at === null || $this->jam === null || ! $gate->allows('aim', $this->jam) ? null : substr((string) $this->aimed_at, 0, 5),
            'is_taking_names' => $this->is_taking_names && $this->jam?->is_taking_names === true,
            'is_taking_names_on_set' => $this->is_taking_names,
            'is_looking_for_performers' => $this->jam_id === null && $this->is_looking_for_performers,
            'owner' => new PersonResource($this->owner),
            'helpers' => PersonResource::collection($this->collaborators),
            'abilities' => [
                'manage' => $gate->allows('manage', $this->resource),
                'rename' => $gate->allows('rename', $this->resource),
                'manage_helpers' => $gate->allows('manageHelpers', $this->resource),
                'hand_over' => $gate->allows('handOver', $this->resource),
                'leave' => $gate->allows('leave', $this->resource),
                'tick_off' => $gate->allows('tickOff', $this->resource),
                'ask_to_play' => $gate->allows('askToPlay', $this->resource),
                'reset_played' => $gate->allows('resetPlayed', $this->resource),
                'put_on_jam' => $this->jam_id === null && (app(SetPolicy::class)->runs($request->user()?->person, $this->resource) || app(SetPolicy::class)->overrides($request->user(), $this->resource)),
                'take_off_jam' => $gate->allows('takeOffJam', $this->resource),
                'feature' => $gate->allows('feature', $this->resource),
                'aim' => $gate->allows('aim', $this->resource),
                'look_for_performers' => $gate->allows('lookForPerformers', $this->resource),
            ],
            'is_planned' => $this->jam_id === null,
            'jam_id' => $this->jam_id,
            'edit_as' => $this->editAs($request),
            'songs' => SetSongResource::collection($this->setSongs),
        ];
    }

    /** @return 'host'|'admin'|null */
    private function editAs(Request $request): ?string
    {
        $user = $request->user();

        if ($user === null) {
            return null;
        }

        return match (app(SetPolicy::class)->editsAs($user, $this->resource)) {
            'host' => 'host',
            'admin' => 'admin',
            default => null,
        };
    }
}
