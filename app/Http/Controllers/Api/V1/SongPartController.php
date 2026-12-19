<?php

namespace App\Http\Controllers\Api\V1;

use App\Actions\Sets\Parts;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\AddPartRequest;
use App\Http\Resources\V1\SheetSetResource;
use App\Models\Part;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class SongPartController extends Controller
{
    /**
     * Adds a part to a song on a set: one from the list, or a name written in.
     */
    public function store(AddPartRequest $request, SetSong $setSong, Parts $parts): SheetSetResource
    {
        $partId = $request->validated('part_id');
        $part = $partId !== null
            ? Part::query()->findOrFail($partId)
            : $parts->writeIn($request->user()->person, (string) $request->validated('name'));

        $parts->add($request->user(), $setSong, $part);

        return new SheetSetResource(Set::loadForSheet($setSong->set, $request->user()->person));
    }

    /**
     * Rubs a part out, with anyone's name on it. Undo with restore.
     */
    public function destroy(Request $request, Slot $slot, Parts $parts): Response
    {
        $parts->rubOut($request->user(), $slot);

        return response()->noContent();
    }

    /**
     * Brings a rubbed-out part back, with the name that was on it.
     */
    public function restore(Request $request, Slot $slot, Parts $parts): SheetSetResource
    {
        $parts->undoRubOut($request->user(), $slot);

        return new SheetSetResource(Set::loadForSheet($slot->setSong->set, $request->user()->person));
    }
}
