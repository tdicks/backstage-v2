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
     * Puts your name in a free slot. 409 if someone got there first.
     */
    public function __invoke(SlotWriteRequest $request, Slot $slot, SignUp $action): SlotResource
    {
        return new SlotResource($action->handle($request->user(), $slot, $request->version()));
    }
}
