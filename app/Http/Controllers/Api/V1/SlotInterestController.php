<?php

namespace App\Http\Controllers\Api\V1;

use App\Actions\Sheet\ShowInterest;
use App\Http\Controllers\Controller;
use App\Http\Resources\V1\SlotResource;
use App\Models\Slot;
use Illuminate\Http\Request;

class SlotInterestController extends Controller
{
    /**
     * "I'm interested": you might play this part. Everyone sees it on the sheet.
     */
    public function store(Request $request, Slot $slot, ShowInterest $action): SlotResource
    {
        return new SlotResource($action->add($request->user(), $slot));
    }

    /**
     * "Not interested now".
     */
    public function destroy(Request $request, Slot $slot, ShowInterest $action): SlotResource
    {
        return new SlotResource($action->remove($request->user(), $slot));
    }
}
