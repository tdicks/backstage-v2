<?php

namespace App\Models;

use App\Enums\JamStatus;
use App\Models\Concerns\HasVersion;
use Database\Factories\JamFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/** One night at a venue. A jam has one sheet: its sets, their songs and slots. */
#[Fillable(['name', 'starts_on', 'description', 'status', 'is_taking_names'])]
class Jam extends Model
{
    /** @use HasFactory<JamFactory> */
    use HasFactory, HasVersion, SoftDeletes;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'starts_on' => 'date',
            'status' => JamStatus::class,
            'is_taking_names' => 'boolean',
        ];
    }

    /** @return BelongsTo<Person, $this> */
    public function host(): BelongsTo
    {
        return $this->belongsTo(Person::class, 'host_person_id');
    }

    /** @return HasMany<Set, $this> */
    public function sets(): HasMany
    {
        return $this->hasMany(Set::class)->orderBy('position')->chaperone('jam');
    }

    /** @return HasMany<Attendance, $this> */
    public function attendances(): HasMany
    {
        return $this->hasMany(Attendance::class);
    }

    public function isInSession(): bool
    {
        return $this->status === JamStatus::InSession;
    }
}
