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
     * Members (people with an account that isn't waiting on its email) whose name matches what you typed. With `jam`, each says
     * whether they're going to it.
     */
    public function index(SearchRequest $request): AnonymousResourceCollection
    {
        $people = Person::query()
            ->whereHas('user', fn ($users) => $users->notLockedOut())
            ->whereNull('anonymised_at')
            ->where('name', 'like', '%'.str_replace(['%', '_'], ['\%', '\_'], $request->search()).'%')
            ->orderBy('name')
            ->limit(8)
            ->when($request->jamId(), fn ($query, int $jamId) => $query->with(['attendances' => fn ($attendances) => $attendances->where('jam_id', $jamId)]))
            ->get();

        return PersonResource::collection($people);
    }
}
