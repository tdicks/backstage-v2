<?php

namespace App\Http\Controllers\Api\V1;

use App\Actions\Sheet\SignUp;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\SlotWriteRequest;
use App\Http\Resources\V1\SlotResource;
use App\Models\Slot;

class SignUpController extends Controller
{
    /**
     * Puts your name in a free slot. 409 if someone got there first. With `swap`, also takes you
     * off your parts on the song that clash with it; `meta.freed` lists them, for Undo.
     */
    public function __invoke(SlotWriteRequest $request, Slot $slot, SignUp $action): SlotResource
    {
        $slot = $action->handle($request->user(), $slot, $request->version(), $request->isSwap());

        return (new SlotResource($slot))->additional([
            'meta' => ['freed' => $action->freed->map(fn (Slot $freed): array => ['id' => $freed->id, 'part' => $freed->part->name])->values()->all()],
        ]);
    }
}
