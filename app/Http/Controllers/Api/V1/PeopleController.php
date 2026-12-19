<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\SearchRequest;
use App\Http\Resources\V1\PersonResource;
use App\Models\Person;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class PeopleController extends Controller
{
    /**
     * Members (people with an account) whose name matches what you typed.
     */
    public function index(SearchRequest $request): AnonymousResourceCollection
    {
        $people = Person::query()
            ->whereNotNull('user_id')
            ->whereNull('anonymised_at')
            ->where('name', 'like', '%'.str_replace(['%', '_'], ['\%', '\_'], $request->search()).'%')
            ->orderBy('name')
            ->limit(8)
            ->get();

        return PersonResource::collection($people);
    }
}
