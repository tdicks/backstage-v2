<?php

namespace App\Http\Controllers\Api\V1;

use App\Actions\Sets\HandOver;
use App\Actions\Sets\MoveSetToJam;
use App\Actions\Sets\RubOutSet;
use App\Actions\Sets\StartSet;
use App\Actions\Sets\UpdateSet;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\HandOverSetRequest;
use App\Http\Requests\Api\V1\PutSetOnJamRequest;
use App\Http\Requests\Api\V1\StartSetRequest;
use App\Http\Requests\Api\V1\UpdateSetRequest;
use App\Http\Resources\V1\SheetSetResource;
use App\Models\Jam;
use App\Models\Person;
use App\Models\Set;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;

class SetController extends Controller
{
    /**
     * Starts a set at the end of the jam's running order, with the name you wrote or named after you.
     */
    public function store(StartSetRequest $request, Jam $jam, StartSet $startSet): SheetSetResource
    {
        $set = $startSet->handle($request->user(), $jam, name: $request->name());

        return new SheetSetResource(Set::loadForSheet($set, $request->user()->person));
    }

    /**
     * Plans a set with no jam yet, with the name you wrote or named after you. Only you, your helpers and the people you put
     * on its parts see it until it goes on a jam.
     */
    public function plan(StartSetRequest $request, StartSet $startSet): SheetSetResource
    {
        $set = $startSet->plan($request->user(), $request->name());

        return new SheetSetResource(Set::loadForSheet($set, $request->user()->person));
    }

    /**
     * One set as it shows on a sheet. A planned set is 404 to anyone not on it.
     */
    public function show(Request $request, Set $set): SheetSetResource
    {
        Gate::forUser($request->user())->authorize('view', $set);

        return new SheetSetResource(Set::loadForSheet($set, $request->user()->person));
    }

    /**
     * Puts a planned set on a jam, at the end of its sheet (Undo with takeOffJam), or moves a set
     * already on a jam straight onto another (Undo by moving it back).
     */
    public function putOnJam(PutSetOnJamRequest $request, Set $set, MoveSetToJam $moveSetToJam): SheetSetResource
    {
        $jam = Jam::query()->findOrFail($request->integer('jam_id'));

        return new SheetSetResource($set->jam_id === null ? $moveSetToJam->putOn($request->user(), $set, $jam) : $moveSetToJam->move($request->user(), $set, $jam));
    }

    /**
     * Takes a set off its jam back to planned, if nothing on it has been played.
     */
    public function takeOffJam(Request $request, Set $set, MoveSetToJam $moveSetToJam): SheetSetResource
    {
        return new SheetSetResource($moveSetToJam->takeOff($request->user(), $set));
    }

    /**
     * Hands the set to someone else to run (its owner, or the jam's host or an admin). The person
     * handing it over stays on as a collaborator unless Undo says they weren't one before.
     */
    public function handOver(HandOverSetRequest $request, Set $set, HandOver $handOver): SheetSetResource
    {
        $person = Person::query()->findOrFail($request->validated('person_id'));
        $set = $handOver->handle($request->user(), $set, $person, $request->boolean('previous_owner_stays', true), $request->boolean('undo'));

        return new SheetSetResource(Set::loadForSheet($set, $request->user()->person));
    }

    /**
     * Renames the set (its owner) or opens and closes its sign-ups. 409 if someone else changed it first.
     */
    public function update(UpdateSetRequest $request, Set $set, UpdateSet $updateSet): SheetSetResource
    {
        return new SheetSetResource($updateSet->handle($request->user(), $set, $request->version(), $request->changes()));
    }

    /**
     * Rubs the set off the sheet, songs and names with it. Undo with restore.
     */
    public function destroy(Request $request, Set $set, RubOutSet $rubOutSet): Response
    {
        $rubOutSet->handle($request->user(), $set);

        return response()->noContent();
    }

    /**
     * Brings a rubbed-out set back as it was.
     */
    public function restore(Request $request, Set $set, RubOutSet $rubOutSet): SheetSetResource
    {
        $rubOutSet->undo($request->user(), $set);

        return new SheetSetResource(Set::loadForSheet($set, $request->user()->person));
    }
}
