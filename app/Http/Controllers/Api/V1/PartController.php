<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\V1\PartResource;
use App\Models\Part;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class PartController extends Controller
{
    /**
     * Every part in use, the standard ones first.
     */
    public function index(): AnonymousResourceCollection
    {
        return PartResource::collection(
            Part::query()->where('is_active', true)->orderByDesc('is_standard')->orderBy('position')->orderBy('name')->get(),
        );
    }
}
