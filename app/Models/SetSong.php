<?php

namespace App\Models;

use App\Models\Concerns\HasVersion;
use Database\Factories\SetSongFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/** A songbook song in a set, at a position, with its slots. */
#[Fillable(['position', 'notes'])]
class SetSong extends Model
{
    /** @use HasFactory<SetSongFactory> */
    use HasFactory, HasVersion, SoftDeletes;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'position' => 'integer',
        ];
    }

    /** @return BelongsTo<Set, $this> */
    public function set(): BelongsTo
    {
        return $this->belongsTo(Set::class);
    }

    /** @return BelongsTo<Song, $this> */
    public function song(): BelongsTo
    {
        return $this->belongsTo(Song::class);
    }

    /** @return BelongsTo<Person, $this> */
    public function askedBy(): BelongsTo
    {
        return $this->belongsTo(Person::class, 'asked_by_person_id');
    }

    /** @return HasMany<Slot, $this> */
    public function slots(): HasMany
    {
        return $this->hasMany(Slot::class)->orderBy('position')->chaperone('setSong');
    }
}
