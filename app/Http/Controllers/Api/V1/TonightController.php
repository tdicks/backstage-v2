<?php

namespace App\Http\Controllers\Api\V1;

use App\Actions\Jams\FreeJams;
use App\Actions\Jams\RunTheNight;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\AimSetRequest;
use App\Http\Requests\Api\V1\BackOnStageRequest;
use App\Http\Requests\Api\V1\FreeJamRequest;
use App\Http\Requests\Api\V1\MoveOnRequest;
use App\Http\Requests\Api\V1\RestoreSetRequest;
use App\Http\Requests\Api\V1\RunningOrderRequest;
use App\Http\Requests\Api\V1\SetNotPlayedRequest;
use App\Http\Resources\V1\JamSheetResource;
use App\Models\Jam;
use App\Models\Set;
use App\Models\SetSong;
use Illuminate\Http\Request;

/**
 * Running the night from the jam's sheet. Every answer is the whole sheet as it is now; the song
 * on now is in `tonight.now`.
 */
class TonightController extends Controller
{
    public function __construct(private RunTheNight $night) {}

    /** Start the jam (the host or an admin, on the day). It never starts by itself. */
    public function start(Request $request, Jam $jam): JamSheetResource
    {
        return $this->sheet($request, $this->night->start($request->user(), $jam));
    }

    /** Undo for Start the jam. */
    public function unstart(Request $request, Jam $jam): JamSheetResource
    {
        return $this->sheet($request, $this->night->unstart($request->user(), $jam));
    }

    /** Finishes the jam, which locks the sheet (the host or an admin). */
    public function finish(Request $request, Jam $jam): JamSheetResource
    {
        return $this->sheet($request, $this->night->finish($request->user(), $jam));
    }

    /** Opens a finished jam again (Undo for finishing it). */
    public function reopen(Request $request, Jam $jam): JamSheetResource
    {
        return $this->sheet($request, $this->night->reopen($request->user(), $jam));
    }

    /**
     * Next song: ticks off the song on now. 409 with the sheet if the jam has already moved on.
     */
    public function next(MoveOnRequest $request, Jam $jam): JamSheetResource
    {
        return $this->sheet($request, $this->night->next($request->user(), $jam, $request->integer('from')));
    }

    /** Skip: moves on without playing the song on now. 409 if the jam has already moved on. */
    public function skip(MoveOnRequest $request, Jam $jam): JamSheetResource
    {
        return $this->sheet($request, $this->night->skip($request->user(), $jam, $request->integer('from')));
    }

    /** Ends the set that's on here; the songs left stay unplayed. 409 if the jam has already moved on. */
    public function endSet(MoveOnRequest $request, Jam $jam): JamSheetResource
    {
        return $this->sheet($request, $this->night->endSet($request->user(), $jam, $request->integer('from')));
    }

    /** Puts the strip back on a song: Undo for Next song, Skip and ending a set. */
    public function back(Request $request, Jam $jam, SetSong $setSong): JamSheetResource
    {
        return $this->sheet($request, $this->night->back($request->user(), $jam, $setSong));
    }

    /** The running order (the host or an admin, on the day). Doesn't move anything on the sheet. */
    public function arrange(RunningOrderRequest $request, Jam $jam): JamSheetResource
    {
        return $this->sheet($request, $this->night->arrange($request->user(), $jam, $request->setIds()));
    }

    /** Put on now: the set goes on ahead of the one that's on. */
    public function putOnNow(Request $request, Jam $jam, Set $set): JamSheetResource
    {
        return $this->sheet($request, $this->night->putOnNow($request->user(), $jam, $set));
    }

    /** Aim the set at roughly a time ("about 9:15"), or stop aiming it. Host or admin, until the jam finishes. */
    public function aim(AimSetRequest $request, Jam $jam, Set $set): JamSheetResource
    {
        return $this->sheet($request, $this->night->aim($request->user(), $jam, $set, $request->aimedAt()));
    }

    /** Start this set when nothing's on (the night starts empty, and each set ending clears the stage). */
    public function startSet(Request $request, Jam $jam, Set $set): JamSheetResource
    {
        return $this->sheet($request, $this->night->startSet($request->user(), $jam, $set));
    }

    /** The set on stage is finished: played as it stands, and the stage is empty. */
    public function finishSet(Request $request, Jam $jam, Set $set): JamSheetResource
    {
        return $this->sheet($request, $this->night->finishSet($request->user(), $jam, $set));
    }

    /** Undo for Finished and Off stage: the set goes back on stage as it was. */
    public function backOnStage(BackOnStageRequest $request, Jam $jam, Set $set): JamSheetResource
    {
        return $this->sheet($request, $this->night->backOnStage($request->user(), $jam, $set, $request->since()));
    }

    /** Clear the stage: nothing's on. Off stage, and Undo for starting a set. */
    public function clearStage(Request $request, Jam $jam): JamSheetResource
    {
        return $this->sheet($request, $this->night->clearStage($request->user(), $jam));
    }

    /**
     * Adds a free jam at the end of the order: a name and a length, no songs (the host or an admin).
     * With `start`, from the empty stage, it goes straight on.
     */
    public function addFreeJam(FreeJamRequest $request, Jam $jam, FreeJams $freeJams): JamSheetResource
    {
        $set = $freeJams->add($request->user(), $jam, $request->freeJamName(), $request->minutes());

        if ($request->startsNow()) {
            $this->night->startSet($request->user(), $jam->unsetRelation('sets'), $set);
        }

        return $this->sheet($request, $jam);
    }

    /** Takes a free jam out of the order. */
    public function removeFreeJam(Request $request, Jam $jam, Set $set, FreeJams $freeJams): JamSheetResource
    {
        $freeJams->remove($request->user(), $jam, $set);

        return $this->sheet($request, $jam);
    }

    /** Undo for taking a free jam out. */
    public function restoreFreeJam(Request $request, Jam $jam, Set $set, FreeJams $freeJams): JamSheetResource
    {
        $freeJams->restore($request->user(), $jam, $set);

        return $this->sheet($request, $jam);
    }

    /** Changes a free jam's name and length. */
    public function updateFreeJam(FreeJamRequest $request, Jam $jam, Set $set, FreeJams $freeJams): JamSheetResource
    {
        $freeJams->update($request->user(), $jam, $set, $request->freeJamName(), $request->minutes());

        return $this->sheet($request, $jam);
    }

    /** Skip tonight: the set's songs stay unplayed. */
    public function skipSet(Request $request, Jam $jam, Set $set): JamSheetResource
    {
        return $this->sheet($request, $this->night->skipSet($request->user(), $jam, $set, true));
    }

    /** Bring back a set skipped tonight. */
    public function bringBack(Request $request, Jam $jam, Set $set): JamSheetResource
    {
        return $this->sheet($request, $this->night->skipSet($request->user(), $jam, $set, false));
    }

    /**
     * Mark as played: ticks off the set's songs still to come. `meta.ticked` lists them, for Undo.
     */
    public function setPlayed(Request $request, Jam $jam, Set $set): JamSheetResource
    {
        $ticked = $this->night->markSetPlayed($request->user(), $jam, $set);

        return $this->sheet($request, $jam)->additional(['meta' => ['ticked' => $ticked]]);
    }

    /** Undo for Mark as played: unticks the songs it ticked. */
    public function setNotPlayed(SetNotPlayedRequest $request, Jam $jam, Set $set): JamSheetResource
    {
        return $this->sheet($request, $this->night->markSetNotPlayed($request->user(), $jam, $set, $request->setSongIds()));
    }

    /**
     * Not played after all: the set and every song on it go back to not played (while the jam is on,
     * it comes up next). `meta.was` is how it was, to send back to restore for Undo.
     */
    public function resetSet(Request $request, Jam $jam, Set $set): JamSheetResource
    {
        $was = $this->night->resetSet($request->user(), $jam, $set);

        return $this->sheet($request, $jam)->additional(['meta' => ['was' => $was]]);
    }

    /** Undo for Not played after all: send back the reset's `meta.was`. */
    public function restoreSet(RestoreSetRequest $request, Jam $jam, Set $set): JamSheetResource
    {
        return $this->sheet($request, $this->night->restoreSet($request->user(), $jam, $set, $request->was()));
    }

    private function sheet(Request $request, Jam $jam): JamSheetResource
    {
        return new JamSheetResource(Jam::loadForSheet($jam->refresh(), $request->user()->person));
    }
}
