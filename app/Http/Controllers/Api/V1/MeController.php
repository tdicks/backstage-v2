<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\V1\MeResource;
use Illuminate\Http\Request;

class MeController extends Controller
{
    /**
     * The person using the app, used by the SPA to start up.
     */
    public function __invoke(Request $request): MeResource
    {
        return new MeResource($request->user());
    }
}
