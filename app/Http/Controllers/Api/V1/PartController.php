<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\V1\PartResource;
use App\Models\Part;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class PartController extends Controller
{
    /**
     * Every part in use, the standard ones first, with how many people say they play each.
     */
    public function index(): AnonymousResourceCollection
    {
        return PartResource::collection(
            Part::query()->where('is_active', true)->withCount('players')->orderByDesc('is_standard')->orderBy('position')->orderBy('name')->get(),
        );
    }
}
