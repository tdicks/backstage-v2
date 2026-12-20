<?php

namespace App\Http\Controllers\Api\V1;

use App\Actions\Sheet\ChooseWhoPlays;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\AskToPlayRequest;
use App\Http\Requests\Api\V1\PutOnRequest;
use App\Http\Resources\V1\QuickPickResource;
use App\Http\Resources\V1\SlotResource;
use App\Models\Person;
use App\Models\Slot;
use App\Support\Sheet\QuickPicks;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Gate;

class WhoPlaysController extends Controller
{
    /**
     * Up to four members to suggest for the part, each with a few words on why.
     */
    public function picks(Request $request, Slot $slot, QuickPicks $picks): AnonymousResourceCollection
    {
        Gate::authorize('manage', Slot::loadForSheet($slot));

        return QuickPickResource::collection($picks->for($slot, $request->user()->person));
    }

    /**
     * Puts someone straight on the part (already agreed), or writes a guest in by name. 409 with the
     * slot as it is now if it changed first. Someone on a part that clashes with it on this song is
     * moved: `meta.freed` lists the parts they came off, for Undo.
     */
    public function putOn(PutOnRequest $request, Slot $slot, ChooseWhoPlays $action): SlotResource
    {
        $guestName = $request->guestName();

        $slot = $guestName === null
            ? $action->putOn($request->user(), $slot, $request->version(), Person::query()->findOrFail($request->integer('person_id')))
            : $action->writeInGuest($request->user(), $slot, $request->version(), $guestName);

        return (new SlotResource($slot))->additional([
            'meta' => ['freed' => $action->freed->map(fn (Slot $freed): array => ['id' => $freed->id, 'part' => $freed->part->name])->values()->all()],
        ]);
    }

    /**
     * Asks a member to play the part. The part is held while anyone's deciding.
     */
    public function ask(AskToPlayRequest $request, Slot $slot, ChooseWhoPlays $action): SlotResource
    {
        return new SlotResource($action->ask($request->user(), $slot, Person::query()->findOrFail($request->integer('person_id'))));
    }
}
