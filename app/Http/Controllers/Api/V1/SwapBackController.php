<?php

namespace App\Http\Controllers\Api\V1;

use App\Actions\Sheet\SwapBack;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\SwapBackRequest;
use App\Http\Resources\V1\SlotResource;
use App\Models\Slot;

class SwapBackController extends Controller
{
    /**
     * Undo for a swap or a move: the name comes off this part and goes back on the parts the swap
     * freed, where they're still free. `meta.not_back` names any it couldn't ("lead guitar (Jo has
     * it)"). 409 if this part changed first.
     */
    public function __invoke(SwapBackRequest $request, Slot $slot, SwapBack $action): SlotResource
    {
        $result = $action->handle($request->user(), $slot, $request->version(), $request->freedIds());

        return (new SlotResource($result['slot']))->additional(['meta' => ['not_back' => $result['not_back']]]);
    }
}
