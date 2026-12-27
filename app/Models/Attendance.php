<?php

namespace App\Models;

use App\Enums\AttendanceStatus;
use Database\Factories\AttendanceFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Whether a person is coming to a jam, and when they checked in at the door. One per person per jam. */
#[Fillable(['status', 'arriving_at', 'checked_in_at'])]
class Attendance extends Model
{
    /** @use HasFactory<AttendanceFactory> */
    use HasFactory;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'status' => AttendanceStatus::class,
            'checked_in_at' => 'datetime',
        ];
    }

    /** Roughly when they expect to arrive, e.g. "21:00". Null when not said. */
    public function arrivingAtForPeople(): ?string
    {
        return $this->arriving_at === null ? null : substr((string) $this->arriving_at, 0, 5);
    }

    /** @return BelongsTo<Jam, $this> */
    public function jam(): BelongsTo
    {
        return $this->belongsTo(Jam::class);
    }

    /** @return BelongsTo<Person, $this> */
    public function person(): BelongsTo
    {
        return $this->belongsTo(Person::class);
    }

    /** @return BelongsTo<Person, $this> */
    public function writtenInBy(): BelongsTo
    {
        return $this->belongsTo(Person::class, 'written_in_by_person_id');
    }
}
