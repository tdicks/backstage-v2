<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\V1\SetPlayingResource;
use App\Models\Set;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

class SetPlayingController extends Controller
{
    /**
     * Who's playing: everyone on a set, whoever runs it first, then you, then A–Z, with the parts
     * they're on and on how many songs. Former members are left out.
     */
    public function show(Request $request, Set $set): SetPlayingResource
    {
        Gate::authorize('view', $set);

        return new SetPlayingResource($set->load(['owner', 'collaborators', 'setSongs.slots.person', 'setSongs.slots.part']));
    }
}
