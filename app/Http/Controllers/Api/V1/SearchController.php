<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\SearchRequest;
use App\Http\Resources\V1\SearchResource;
use App\Support\SearchEverything;

class SearchController extends Controller
{
    /**
     * Search everything: songs, people, sets and jams matching `search`, past and future, limited
     * to what you can already see. `order` lists the kinds found, best match first.
     */
    public function __invoke(SearchRequest $request, SearchEverything $search): SearchResource
    {
        return new SearchResource($search->find($request->search(), $request->user()->person));
    }
}
