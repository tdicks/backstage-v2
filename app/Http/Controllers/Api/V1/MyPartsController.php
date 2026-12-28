<?php

namespace App\Http\Controllers\Api\V1;

use App\Actions\People\UpdateMember;
use App\Actions\Sets\Parts;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\UpdateMyPartsRequest;
use App\Http\Requests\Api\V1\WriteInMyPartRequest;
use App\Http\Resources\V1\MeResource;

class MyPartsController extends Controller
{
    /**
     * "What do you play?": replaces the parts you play. Used for quick picks ("Plays bass").
     */
    public function update(UpdateMyPartsRequest $request, UpdateMember $members): MeResource
    {
        $user = $request->user();
        $members->parts($user->person, array_map('intval', $request->validated('part_ids')));

        return new MeResource($user);
    }

    /**
     * "Something else": adds a part you play that isn't standard. One already on the shared list
     * (any case) is reused; otherwise it joins the list, crowdsourced like the songbook.
     */
    public function store(WriteInMyPartRequest $request, Parts $parts): MeResource
    {
        $user = $request->user();
        $part = $parts->writeIn($user->person, $request->validated('name'));
        $user->person->parts()->syncWithoutDetaching([$part->id]);

        return new MeResource($user);
    }
}
