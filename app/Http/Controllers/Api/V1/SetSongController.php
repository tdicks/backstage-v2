<?php

namespace App\Http\Controllers\Api\V1;

use App\Actions\Sets\AddSong;
use App\Actions\Sets\MoveSong;
use App\Actions\Sets\ReorderSongs;
use App\Actions\Sets\RubOutSong;
use App\Actions\Sets\TickOffSong;
use App\Actions\Sets\WriteSongNote;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\AddSongRequest;
use App\Http\Requests\Api\V1\MoveSongRequest;
use App\Http\Requests\Api\V1\ReorderSongsRequest;
use App\Http\Requests\Api\V1\UpdateSetSongRequest;
use App\Http\Resources\V1\SheetSetResource;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Song;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class SetSongController extends Controller
{
    /**
     * Writes a songbook song at the end of the set, with its usual parts free.
     */
    public function store(AddSongRequest $request, Set $set, AddSong $addSong): SheetSetResource
    {
        $addSong->handle($request->user(), $set, Song::query()->findOrFail($request->validated('song_id')));

        return new SheetSetResource(Set::loadForSheet($set, $request->user()->person));
    }

    /**
     * Moves the song one place up or down its set.
     */
    public function move(MoveSongRequest $request, SetSong $setSong, MoveSong $moveSong): SheetSetResource
    {
        $moveSong->handle($request->user(), $setSong, (string) $request->validated('direction'));

        return new SheetSetResource(Set::loadForSheet($setSong->set, $request->user()->person));
    }

    /**
     * Puts the set's songs in a new order. Undo sends the earlier order with `undo`.
     */
    public function reorder(ReorderSongsRequest $request, Set $set, ReorderSongs $reorderSongs): SheetSetResource
    {
        $reorderSongs->handle($request->user(), $set, $request->setSongIds(), $request->boolean('undo'));

        return new SheetSetResource(Set::loadForSheet($set, $request->user()->person));
    }

    /**
     * Writes, changes or rubs out the song's note.
     */
    public function update(UpdateSetSongRequest $request, SetSong $setSong, WriteSongNote $writeSongNote): SheetSetResource
    {
        $writeSongNote->handle($request->user(), $setSong, $request->validated('note'));

        return new SheetSetResource(Set::loadForSheet($setSong->set, $request->user()->person));
    }

    /**
     * Rubs the song off its set. Undo with restore.
     */
    public function destroy(Request $request, SetSong $setSong, RubOutSong $rubOutSong): Response
    {
        $rubOutSong->handle($request->user(), $setSong);

        return response()->noContent();
    }

    /**
     * Brings a rubbed-out song back, with its names.
     */
    public function restore(Request $request, SetSong $setSong, RubOutSong $rubOutSong): SheetSetResource
    {
        $rubOutSong->undo($request->user(), $setSong);

        return new SheetSetResource(Set::loadForSheet($setSong->set, $request->user()->person));
    }

    /**
     * Ticks the song off as played.
     */
    public function played(Request $request, SetSong $setSong, TickOffSong $tickOffSong): SheetSetResource
    {
        $tickOffSong->handle($request->user(), $setSong, true);

        return new SheetSetResource(Set::loadForSheet($setSong->set, $request->user()->person));
    }

    /**
     * Unticks the song (also the Undo for ticking it off).
     */
    public function notPlayed(Request $request, SetSong $setSong, TickOffSong $tickOffSong): SheetSetResource
    {
        $tickOffSong->handle($request->user(), $setSong, false);

        return new SheetSetResource(Set::loadForSheet($setSong->set, $request->user()->person));
    }
}
