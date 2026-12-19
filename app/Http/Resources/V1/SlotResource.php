<?php

namespace App\Http\Resources\V1;

use App\Models\Slot;
use App\Models\SlotAsk;
use App\Models\SwapAsk;
use App\Policies\SetPolicy;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Gate;

/**
 * One part on a song, whose name is down, and who's been asked to play it (the part is held for
 * them until someone says yes). `swap_asks` are members asking the holder for the part: the holder
 * and the set's runners see all of them, everyone else only their own. `abilities` says what the
 * person looking can do; `ask_to_swap_refusal` says why they can't ask for someone else's part when
 * that's worth saying (a guest's name, a clash), and is null otherwise.
 *
 * @mixin Slot
 */
class SlotResource extends JsonResource
{
    /**
     * @return array{id: int, version: int, part: array{id: int, name: string}, person: PersonResource|null, asks: array<int, array{id: int, person: PersonResource, asked_by: PersonResource|null}>, swap_asks: array<int, array{id: int, person: PersonResource}>, abilities: array{sign_up: bool, take_name_off: bool, ask_to_swap: bool}, ask_to_swap_refusal: string|null}
     */
    public function toArray(Request $request): array
    {
        $gate = Gate::forUser($request->user());
        $viewer = $request->user()?->person;
        $seesAllSwapAsks = $viewer !== null && ($this->person_id === $viewer->id || app(SetPolicy::class)->runs($viewer, $this->setSong->set));
        $swap = $gate->inspect('askToSwap', $this->resource);

        return [
            'id' => $this->id,
            'version' => $this->version,
            'part' => ['id' => $this->part->id, 'name' => $this->part->name],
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
            'abilities' => [
                'sign_up' => $gate->allows('signUp', $this->resource),
                'take_name_off' => $gate->allows('takeNameOff', $this->resource),
                'ask_to_swap' => $swap->allowed(),
            ],
            'ask_to_swap_refusal' => $swap->denied() && $swap->code() !== 'closed' ? $swap->message() : null,
        ];
    }
}
