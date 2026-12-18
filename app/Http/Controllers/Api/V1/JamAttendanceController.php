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
     * Answers "Are you coming?" for this jam.
     *
     * @response array{data: array{status: 'coming'|'not_coming'}}
     */
    public function __invoke(SetAttendanceRequest $request, Jam $jam, SetAttendance $setAttendance): JsonResponse
    {
        $attendance = $setAttendance->handle($request->user(), $jam, $request->status());

        return response()->json(['data' => ['status' => $attendance->status->value]]);
    }
}
