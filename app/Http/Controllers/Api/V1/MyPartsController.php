<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\UpdateMyPartsRequest;
use App\Http\Resources\V1\MeResource;

class MyPartsController extends Controller
{
    /**
     * "What do you play?": replaces the parts you play. Used for quick picks ("Plays bass").
     */
    public function __invoke(UpdateMyPartsRequest $request): MeResource
    {
        $user = $request->user();
        $user->person->parts()->sync($request->validated('part_ids'));

        return new MeResource($user);
    }
}
