<?php

namespace App\Http\Controllers\Api\V1;

use App\Actions\Jams\SetAttendance;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\SetAttendanceRequest;
use App\Models\Jam;
use Illuminate\Http\JsonResponse;

class JamAttendanceController extends Controller
{
    /**
     * Answers "Are you going?" for this jam, and optionally roughly when you'll arrive.
     *
     * @response array{data: array{status: 'coming'|'not_coming', arriving_at: string|null}}
     */
    public function __invoke(SetAttendanceRequest $request, Jam $jam, SetAttendance $setAttendance): JsonResponse
    {
        $attendance = $setAttendance->handle($request->user(), $jam, $request->status(), $request->arrival());

        return response()->json(['data' => ['status' => $attendance->status->value, 'arriving_at' => $attendance->arrivingAtForPeople()]]);
    }
}
