<?php

namespace App\Models;

use App\Models\Concerns\HasVersion;
use Database\Factories\SetFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * A group of songs run by one person. On a jam's sheet, or on no jam yet (planned in advance).
 * Collaborators are deputies: songs, parts, slots and asks, but not the set's name or settings.
 */
#[Fillable(['name', 'description', 'position', 'is_taking_names', 'anyone_can_take', 'takes_song_asks', 'played_at'])]
class Set extends Model
{
    /** @use HasFactory<SetFactory> */
    use HasFactory, HasVersion, SoftDeletes;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'position' => 'integer',
            'is_taking_names' => 'boolean',
            'anyone_can_take' => 'boolean',
            'takes_song_asks' => 'boolean',
            'played_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<Jam, $this> */
    public function jam(): BelongsTo
    {
        return $this->belongsTo(Jam::class);
    }

    /** @return BelongsTo<Person, $this> */
    public function owner(): BelongsTo
    {
        return $this->belongsTo(Person::class, 'owner_person_id');
    }

    /** @return BelongsToMany<Person, $this> */
    public function collaborators(): BelongsToMany
    {
        return $this->belongsToMany(Person::class, 'set_collaborators')->withTimestamps();
    }

    /** @return HasMany<SetSong, $this> */
    public function setSongs(): HasMany
    {
        return $this->hasMany(SetSong::class)->orderBy('position')->chaperone('set');
    }

    public function isPlanned(): bool
    {
        return $this->jam_id === null;
    }
}
