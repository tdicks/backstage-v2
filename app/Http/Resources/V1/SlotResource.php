<?php

namespace App\Http\Resources\V1;

use App\Models\Slot;
use App\Models\SlotAsk;
use App\Models\SlotInterest;
use App\Models\SwapAsk;
use App\Policies\SetPolicy;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Gate;

/**
 * One part on a song, whose name is down, and who's been asked to play it (the part is held for
 * them until someone says yes). `swap_asks` are members asking the holder for the part: the holder
 * and the set's runners see all of them, everyone else only their own. `abilities` says what the
 * person looking can do; `ask_to_swap_refusal` says why they can't ask for someone else's part when
 * that's worth saying (a guest's name), and is null otherwise. `would_free` is the viewer's other
 * parts on the song that clash with this one: taking it ("Swap to drums", with `abilities.swap_to`),
 * or being given it, takes them off those. `interested` is who said "I'm interested", seen by
 * everyone (agreed 2026-12-21), never the person on the part.
 *
 * @mixin Slot
 */
class SlotResource extends JsonResource
{
    /**
     * @return array{id: int, version: int, part: array{id: int, name: string, short_name: string|null}, person: PersonResource|null, asks: array<int, array{id: int, person: PersonResource, asked_by: PersonResource|null}>, swap_asks: array<int, array{id: int, person: PersonResource}>, interested: array<int, PersonResource>, abilities: array{sign_up: bool, swap_to: bool, take_name_off: bool, ask_to_swap: bool, show_interest: bool}, ask_to_swap_refusal: string|null, would_free: array<int, array{id: int, part: string}>}
     */
    public function toArray(Request $request): array
    {
        $gate = Gate::forUser($request->user());
        $viewer = $request->user()?->person;
        $seesAllSwapAsks = $viewer !== null && ($this->person_id === $viewer->id || app(SetPolicy::class)->runs($viewer, $this->setSong->set));
        $swap = $gate->inspect('askToSwap', $this->resource);
        $signUp = $gate->allows('signUp', $this->resource);
        $wouldFree = $viewer === null || $this->person_id === $viewer->id ? new Collection : $this->clashingSlotsFor($viewer);

        return [
            'id' => $this->id,
            'version' => $this->version,
            'part' => ['id' => $this->part->id, 'name' => $this->part->name, 'short_name' => $this->part->short_name],
            'person' => $this->person ? new PersonResource($this->person) : null,
            'asks' => $this->asks->map(fn (SlotAsk $ask): array => [
                'id' => $ask->id,
                'person' => new PersonResource($ask->person),
                'asked_by' => $ask->askedBy ? new PersonResource($ask->askedBy) : null,
            ])->all(),
            'swap_asks' => $this->pendingSwapAsks()
                ->filter(fn (SwapAsk $ask): bool => $seesAllSwapAsks || $ask->person_id === $viewer?->id)
                ->map(fn (SwapAsk $ask): array => ['id' => $ask->id, 'person' => new PersonResource($ask->person)])
                ->values()
                ->all(),
            'interested' => $this->interests
                ->filter(fn (SlotInterest $interest): bool => $interest->person_id !== $this->person_id)
                ->map(fn (SlotInterest $interest): PersonResource => new PersonResource($interest->person))
                ->values()
                ->all(),
            'abilities' => [
                'sign_up' => $signUp,
                'swap_to' => ! $signUp && $wouldFree->isNotEmpty() && $gate->allows('signUp', [$this->resource, true]),
                'take_name_off' => $gate->allows('takeNameOff', $this->resource),
                'ask_to_swap' => $swap->allowed(),
                'show_interest' => $gate->allows('showInterest', $this->resource),
            ],
            'ask_to_swap_refusal' => $swap->denied() && $swap->code() !== 'closed' ? $swap->message() : null,
            'would_free' => $wouldFree->map(fn (Slot $slot): array => ['id' => (int) $slot->id, 'part' => $slot->part->name])->values()->all(),
        ];
    }
}
