<?php

namespace App\Http\Controllers\Api\V1;

use App\Actions\Sets\RubOutSet;
use App\Actions\Sets\StartSet;
use App\Actions\Sets\UpdateSet;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\UpdateSetRequest;
use App\Http\Resources\V1\SheetSetResource;
use App\Models\Jam;
use App\Models\Set;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class SetController extends Controller
{
    /**
     * Starts a set at the end of the jam's running order, named after you.
     */
    public function store(Request $request, Jam $jam, StartSet $startSet): SheetSetResource
    {
        $set = $startSet->handle($request->user(), $jam);

        return new SheetSetResource(Set::loadForSheet($set, $request->user()->person));
    }

    /**
     * Renames the set (its owner) or stops and starts it taking names. 409 if someone else changed it first.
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
