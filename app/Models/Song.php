<?php

namespace App\Models;

use Database\Factories\SongFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * An entry in the one shared songbook. Every set song points at one of these; there are no
 * per-set copies. The normalised columns are set by the songbook normaliser and used for matching.
 */
#[Fillable(['title', 'artist', 'is_standard', 'duration_seconds', 'source', 'source_id'])]
class Song extends Model
{
    /** @use HasFactory<SongFactory> */
    use HasFactory;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'is_standard' => 'boolean',
            'duration_seconds' => 'integer',
        ];
    }

    /** @return BelongsTo<Person, $this> */
    public function addedBy(): BelongsTo
    {
        return $this->belongsTo(Person::class, 'added_by_person_id');
    }

    /**
     * The parts this song usually has, in order.
     *
     * @return BelongsToMany<Part, $this>
     */
    public function usualParts(): BelongsToMany
    {
        return $this->belongsToMany(Part::class, 'song_parts')->withPivot('position')->orderByPivot('position')->withTimestamps();
    }

    /** @return HasMany<SetSong, $this> */
    public function setSongs(): HasMany
    {
        return $this->hasMany(SetSong::class);
    }
}
