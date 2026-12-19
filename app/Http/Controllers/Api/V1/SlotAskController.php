<?php

namespace App\Http\Controllers\Api\V1;

use App\Actions\Sheet\AnswerAsk;
use App\Actions\Sheet\ChooseWhoPlays;
use App\Http\Controllers\Controller;
use App\Http\Resources\V1\SlotResource;
use App\Models\SlotAsk;
use Illuminate\Http\Request;

class SlotAskController extends Controller
{
    /**
     * "Stop asking Jo", by the people running the set.
     */
    public function destroy(Request $request, SlotAsk $slotAsk, ChooseWhoPlays $action): SlotResource
    {
        return new SlotResource($action->withdraw($request->user(), $slotAsk));
    }

    /**
     * Undo for "Stop asking Jo".
     */
    public function restore(Request $request, SlotAsk $slotAsk, ChooseWhoPlays $action): SlotResource
    {
        return new SlotResource($action->askAgain($request->user(), $slotAsk));
    }

    /**
     * "I'm in": puts your name down and withdraws the other asks. 409 with the slot as it is now if
     * someone else said yes first.
     */
    public function accept(Request $request, SlotAsk $slotAsk, AnswerAsk $action): SlotResource
    {
        return new SlotResource($action->accept($request->user(), $slotAsk));
    }

    /**
     * "Not this time".
     */
    public function decline(Request $request, SlotAsk $slotAsk, AnswerAsk $action): SlotResource
    {
        return new SlotResource($action->decline($request->user(), $slotAsk));
    }
}
