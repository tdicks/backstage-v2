<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\AttendanceStatus;
use App\Http\Controllers\Controller;
use App\Http\Resources\V1\JamGoingResource;
use App\Models\Attendance;
use App\Models\Jam;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

class JamGoingController extends Controller
{
    /**
     * Who's going: everyone who said they're going to the jam, you first and then A–Z, with the parts
     * they play and roughly when they'll arrive. Former members are left out.
     */
    public function show(Request $request, Jam $jam): JamGoingResource
    {
        Gate::authorize('view', $jam);

        $youId = $request->user()->person?->id;

        $going = $jam->attendances()
            ->where('status', AttendanceStatus::Coming)
            ->with(['person.parts' => fn ($parts) => $parts->orderBy('position')])
            ->get()
            ->filter(fn (Attendance $attendance): bool => $attendance->person !== null && ! $attendance->person->isAnonymised() && ! $attendance->person->isHiddenFrom($request->user()))
            ->sortBy(fn (Attendance $attendance): string => ($attendance->person_id === $youId ? '0' : '1').mb_strtolower($attendance->person->name))
            ->values();

        return new JamGoingResource($jam, $going);
    }
}
