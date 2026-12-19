<?php

namespace App\Http\Controllers\Api\V1;

use App\Actions\Sets\AddToSongbook;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\AddToSongbookRequest;
use App\Http\Requests\Api\V1\SearchRequest;
use App\Http\Resources\V1\SongResource;
use App\Support\Songbook\SongSearch;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class SongController extends Controller
{
    /**
     * Songbook songs matching what you typed, standards first.
     */
    public function index(SearchRequest $request, SongSearch $songSearch): AnonymousResourceCollection
    {
        return SongResource::collection($songSearch->find($request->search()))
            ->additional(['meta' => ['written_as' => $songSearch->writtenAs($request->search())]]);
    }

    /**
     * Writes a song into the songbook (201), or returns the one already there (200).
     */
    public function store(AddToSongbookRequest $request, AddToSongbook $addToSongbook): SongResource
    {
        $song = $addToSongbook->handle(
            $request->user(),
            (string) $request->validated('title'),
            (string) $request->validated('artist'),
            $request->filled('deezer_id') ? (string) $request->validated('deezer_id') : null,
            $request->filled('duration_seconds') ? (int) $request->validated('duration_seconds') : null,
        );

        return new SongResource($song->load('usualParts'));
    }
}
