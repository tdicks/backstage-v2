<?php

namespace App\Models;

use App\Support\Songbook\SongNormaliser;
use Database\Factories\SongFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * An entry in the one shared songbook. Every set song points at one of these; there are no
 * per-set copies. The normalised columns are kept up to date by the songbook normaliser whenever the
 * song is saved, and are what matching compares.
 */
#[Fillable(['title', 'artist', 'is_standard', 'duration_seconds', 'source', 'source_id'])]
class Song extends Model
{
    /** @use HasFactory<SongFactory> */
    use HasFactory;

    protected static function booted(): void
    {
        static::saving(function (Song $song): void {
            $normaliser = app(SongNormaliser::class);
            $song->normalised_title = $normaliser->title($song->title);
            $song->normalised_artist = $normaliser->artist($song->artist);
        });
    }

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

    /**
     * "I can play this": who can play which part on this song.
     *
     * @return HasMany<Capability, $this>
     */
    public function capabilities(): HasMany
    {
        return $this->hasMany(Capability::class);
    }

    /** @return HasMany<SetSong, $this> */
    public function setSongs(): HasMany
    {
        return $this->hasMany(SetSong::class);
    }
}
