<?php

namespace App\Actions\Jams;

use App\Enums\AttendanceStatus;
use App\Models\Attendance;
use App\Models\Jam;
use App\Models\Person;
use App\Models\User;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

/**
 * "I'm here": checking in on the night, yourself or (for the host and admins) someone else or a
 * written-in guest. Being here also counts as going. Checking out ("Not here after all", or Undo)
 * only clears the check-in.
 */
class CheckIn
{
    public function handle(User $user, Jam $jam, Person $person): Attendance
    {
        Gate::forUser($user)->authorize('checkIn', [$jam, $person]);

        if ($person->isAnonymised() || $person->merged_into_person_id !== null) {
            throw ValidationException::withMessages(['person' => "They can't be checked in."]);
        }

        $attendance = $this->attendance($jam, $person);
        $attendance->status = AttendanceStatus::Coming;
        $attendance->checked_in_at ??= now();
        $attendance->save();

        return $attendance;
    }

    public function checkOut(User $user, Jam $jam, Person $person): void
    {
        Gate::forUser($user)->authorize('checkIn', [$jam, $person]);

        Attendance::query()->where('jam_id', $jam->id)->where('person_id', $person->id)->update(['checked_in_at' => null]);
    }

    /**
     * Writes in a guest at the door. A guest already on this jam with the same name (ignoring
     * case), on the sheet or checked in, is the same guest.
     */
    public function writeInGuest(User $user, Jam $jam, string $name): Person
    {
        Gate::forUser($user)->authorize('checkInOthers', $jam);

        $guest = Person::query()
            ->guests()
            ->whereRaw('lower(name) = ?', [mb_strtolower($name)])
            ->where(fn ($query) => $query
                ->whereHas('slots.setSong.set', fn ($sets) => $sets->where('jam_id', $jam->id))
                ->orWhereHas('attendances', fn ($attendances) => $attendances->where('jam_id', $jam->id)))
            ->first() ?? Person::query()->create(['name' => $name]);

        $this->handle($user, $jam, $guest);

        return $guest;
    }

    private function attendance(Jam $jam, Person $person): Attendance
    {
        return Attendance::query()->where('jam_id', $jam->id)->where('person_id', $person->id)->first()
            ?? (new Attendance)->forceFill(['jam_id' => $jam->id, 'person_id' => $person->id]);
    }
}
