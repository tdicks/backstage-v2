<?php

namespace App\Http\Controllers\Api\V1;

use App\Actions\Sheet\TakeNameOff;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\SlotWriteRequest;
use App\Http\Resources\V1\SlotResource;
use App\Models\Slot;

class TakeNameOffController extends Controller
{
    /**
     * Takes your name off a slot. 409 if the slot changed since you looked.
     */
    public function __invoke(SlotWriteRequest $request, Slot $slot, TakeNameOff $action): SlotResource
    {
        return new SlotResource($action->handle($request->user(), $slot, $request->version()));
    }
}
