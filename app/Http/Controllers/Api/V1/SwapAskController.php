<?php

namespace App\Http\Controllers\Api\V1;

use App\Actions\Sheet\AskToSwap;
use App\Http\Controllers\Controller;
use App\Http\Resources\V1\SlotResource;
use App\Models\Slot;
use App\Models\SwapAsk;
use Illuminate\Http\Request;

class SwapAskController extends Controller
{
    /**
     * "Ask Jo for bass": asks whoever holds the part to let you have it.
     */
    public function store(Request $request, Slot $slot, AskToSwap $action): SlotResource
    {
        return new SlotResource($action->ask($request->user(), $slot));
    }

    /**
     * "Stop asking", by the person who asked.
     */
    public function destroy(Request $request, SwapAsk $swapAsk, AskToSwap $action): SlotResource
    {
        return new SlotResource($action->withdraw($request->user(), $swapAsk));
    }

    /**
     * Undo for "Stop asking" or "Keep it". 409 if the part has changed hands since.
     */
    public function restore(Request $request, SwapAsk $swapAsk, AskToSwap $action): SlotResource
    {
        return new SlotResource($action->restore($request->user(), $swapAsk));
    }

    /**
     * "Let Sam have it", by the person asked. 409 with the slot as it is now if it changed first.
     */
    public function accept(Request $request, SwapAsk $swapAsk, AskToSwap $action): SlotResource
    {
        return new SlotResource($action->accept($request->user(), $swapAsk));
    }

    /**
     * "Keep it", by the person asked.
     */
    public function decline(Request $request, SwapAsk $swapAsk, AskToSwap $action): SlotResource
    {
        return new SlotResource($action->decline($request->user(), $swapAsk));
    }

    /**
     * Undo for "Let Sam have it": puts the holder back while Sam is still on the part.
     */
    public function takeBack(Request $request, SwapAsk $swapAsk, AskToSwap $action): SlotResource
    {
        return new SlotResource($action->takeBack($request->user(), $swapAsk));
    }
}
