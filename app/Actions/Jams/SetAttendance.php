<?php

namespace App\Actions\Jams;

use App\Enums\AttendanceStatus;
use App\Models\Attendance;
use App\Models\Jam;
use App\Models\User;
use Illuminate\Support\Facades\Gate;

/** Answers "Are you coming?" for a jam. Checking in at the door is kept as it is. */
class SetAttendance
{
    public function handle(User $user, Jam $jam, AttendanceStatus $status): Attendance
    {
        Gate::forUser($user)->authorize('setAttendance', $jam);

        $attendance = Attendance::query()
            ->where('jam_id', $jam->id)
            ->where('person_id', $user->person->id)
            ->first()
            ?? (new Attendance)->forceFill(['jam_id' => $jam->id, 'person_id' => $user->person->id]);

        $attendance->status = $status;
        $attendance->save();

        return $attendance;
    }
}
