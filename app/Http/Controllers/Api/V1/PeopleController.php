<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\SearchRequest;
use App\Http\Resources\V1\DirectoryPersonResource;
use App\Http\Resources\V1\PersonCardResource;
use App\Http\Resources\V1\PersonResource;
use App\Models\Person;
use Illuminate\Http\Request;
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
            ->seenBy($request->user())
            ->where('name', 'like', '%'.str_replace(['%', '_'], ['\%', '\_'], $request->search()).'%')
            ->orderBy('name')
            ->limit(8)
            ->when($request->jamId(), fn ($query, int $jamId) => $query->with(['attendances' => fn ($attendances) => $attendances->where('jam_id', $jamId)]))
            ->get();

        return PersonResource::collection($people);
    }

    /**
     * People (You › People): everyone listed, A–Z, with what they play and their few words. The page
     * filters by part and searches on the phone.
     */
    public function directory(Request $request): AnonymousResourceCollection
    {
        $people = Person::query()
            ->listed()
            ->seenBy($request->user())
            ->with(['parts' => fn ($parts) => $parts->orderBy('position')])
            ->orderBy('name')
            ->get();

        return DirectoryPersonResource::collection($people);
    }

    /**
     * A person's card. Anyone can be opened from a sheet, including people who turned off "Show me
     * in People" and guests; former members and merged guests can't.
     */
    public function show(Person $person): PersonCardResource
    {
        abort_if($person->isAnonymised() || $person->merged_into_person_id !== null, 404);

        return new PersonCardResource($person->load(['parts' => fn ($parts) => $parts->orderBy('position')]));
    }
}
