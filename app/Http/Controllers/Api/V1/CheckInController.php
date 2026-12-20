<?php

namespace App\Http\Controllers\Api\V1;

use App\Actions\Jams\CheckIn;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\WriteInGuestRequest;
use App\Http\Resources\V1\JamSheetResource;
use App\Models\Jam;
use App\Models\Person;
use Illuminate\Http\Request;

/**
 * Checking in on the night, from the jam's sheet. Every answer is the whole sheet as it is now;
 * who's here is in `door`.
 */
class CheckInController extends Controller
{
    public function __construct(private CheckIn $checkIn) {}

    /** "I'm here": checks you in. Also counts as going. */
    public function storeYou(Request $request, Jam $jam): JamSheetResource
    {
        return $this->store($request, $jam, $request->user()->person);
    }

    /** "Not here after all", or Undo for "I'm here". */
    public function destroyYou(Request $request, Jam $jam): JamSheetResource
    {
        return $this->destroy($request, $jam, $request->user()->person);
    }

    /** Checking someone in by name: yourself, or the host or an admin checking someone else in. Also counts as going. */
    public function store(Request $request, Jam $jam, Person $person): JamSheetResource
    {
        $this->checkIn->handle($request->user(), $jam, $person);

        return $this->sheet($request, $jam);
    }

    /** Takes someone's check-in off: yourself, or anyone for the host and admins. */
    public function destroy(Request $request, Jam $jam, Person $person): JamSheetResource
    {
        $this->checkIn->checkOut($request->user(), $jam, $person);

        return $this->sheet($request, $jam);
    }

    /**
     * Writes in a guest at the door and checks them in (the host or an admin). `meta.person_id`
     * is the guest, for Undo.
     */
    public function guest(WriteInGuestRequest $request, Jam $jam): JamSheetResource
    {
        $guest = $this->checkIn->writeInGuest($request->user(), $jam, $request->name());

        return $this->sheet($request, $jam)->additional(['meta' => ['person_id' => $guest->id]]);
    }

    private function sheet(Request $request, Jam $jam): JamSheetResource
    {
        return new JamSheetResource(Jam::loadForSheet($jam->refresh(), $request->user()->person));
    }
}
