<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\V1\DisplayResource;
use App\Models\Display;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Gate;

class DisplayController extends Controller
{
    /**
     * The displays a jam can be shown on, A–Z. Admins only.
     */
    public function index(): AnonymousResourceCollection
    {
        Gate::authorize('viewAny', Display::class);

        return DisplayResource::collection(Display::query()->orderBy('name')->get());
    }
}
