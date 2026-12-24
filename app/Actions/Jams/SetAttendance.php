<?php

namespace App\Actions\Jams;

use App\Enums\AttendanceStatus;
use App\Models\Attendance;
use App\Models\Jam;
use App\Models\User;
use Illuminate\Support\Facades\Gate;

/**
 * Answers "Are you going?" for a jam, and roughly when you'll arrive (agreed 2026-12-24: optional).
 * Not going forgets the time; leaving the time out keeps the one already given. Checking in at the
 * door is kept as it is.
 */
class SetAttendance
{
    /**
     * @param  array{arriving_at?: string|null}  $arrival
     */
    public function handle(User $user, Jam $jam, AttendanceStatus $status, array $arrival = []): Attendance
    {
        Gate::forUser($user)->authorize('setAttendance', $jam);

        $attendance = Attendance::query()
            ->where('jam_id', $jam->id)
            ->where('person_id', $user->person->id)
            ->first()
            ?? (new Attendance)->forceFill(['jam_id' => $jam->id, 'person_id' => $user->person->id]);

        $attendance->status = $status;

        if ($status !== AttendanceStatus::Coming) {
            $attendance->arriving_at = null;
        } elseif (array_key_exists('arriving_at', $arrival)) {
            $attendance->arriving_at = $arrival['arriving_at'];
        }

        $attendance->save();

        return $attendance;
    }
}
