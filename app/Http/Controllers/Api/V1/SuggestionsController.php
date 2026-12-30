<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\UpdateSuggestionsRequest;
use App\Http\Resources\V1\MeResource;

/**
 * Suggestions from what you've played (agreed 2026-12-30), on by default. Off, Parts you could
 * play lists the parts you play, soonest jam first, using nothing else about you.
 */
class SuggestionsController extends Controller
{
    /**
     * Suggestions on or off.
     */
    public function update(UpdateSuggestionsRequest $request): MeResource
    {
        $request->user()->forceFill(['suggestions' => $request->boolean('on')])->save();

        return new MeResource($request->user());
    }
}
