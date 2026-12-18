<?php

namespace App\Http\Controllers\Api\V1;

use App\Actions\Venues\AddVenue;
use App\Actions\Venues\UpdateVenue;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\AddVenueRequest;
use App\Http\Requests\Api\V1\UpdateVenueRequest;
use App\Http\Resources\V1\VenueResource;
use App\Models\Venue;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Gate;

class VenueController extends Controller
{
    /**
     * Saved venues, most recently used first. Admins only.
     */
    public function index(): AnonymousResourceCollection
    {
        Gate::authorize('viewAny', Venue::class);

        $venues = Venue::query()
            ->withMax('jams', 'starts_on')
            ->orderByDesc('jams_max_starts_on')
            ->orderBy('name')
            ->get();

        return VenueResource::collection($venues);
    }

    /**
     * Saves a venue (201), or returns the saved one with that name (200).
     */
    public function store(AddVenueRequest $request, AddVenue $addVenue): VenueResource
    {
        return new VenueResource($addVenue->handle($request->user(), (string) $request->validated('name'), $request->validated('address')));
    }

    /**
     * Fixes a venue's name or address, everywhere it's used.
     */
    public function update(UpdateVenueRequest $request, Venue $venue, UpdateVenue $updateVenue): VenueResource
    {
        return new VenueResource($updateVenue->handle($request->user(), $venue, $request->changes()));
    }
}
