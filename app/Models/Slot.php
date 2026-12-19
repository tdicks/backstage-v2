<?php

namespace App\Models;

use App\Models\Concerns\HasVersion;
use Database\Factories\SlotFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * One part on one set song, with whoever's name is down (or nobody). A person can hold several
 * parts on a song (sing and play guitar), but never the same part twice; a unique index enforces
 * that, and part conflicts rule out combinations like drums and lead vocals. Taking a free slot is a conditional update, so
 * two people tapping at once can't both win.
 */
#[Fillable(['position'])]
class Slot extends Model
{
    /** @use HasFactory<SlotFactory> */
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

    /** @return BelongsTo<SetSong, $this> */
    public function setSong(): BelongsTo
    {
        return $this->belongsTo(SetSong::class);
    }

    /** @return BelongsTo<Part, $this> */
    public function part(): BelongsTo
    {
        return $this->belongsTo(Part::class);
    }

    /** @return BelongsTo<Person, $this> */
    public function person(): BelongsTo
    {
        return $this->belongsTo(Person::class);
    }

    /**
     * Loads what the sheet and the slot rules need: the part, whose name it is (with their answer
     * to "Are you going?" for this jam), and the song's other slots, set and jam.
     */
    public static function loadForSheet(Slot $slot): Slot
    {
        $slot->loadMissing(['part', 'setSong.set.jam', 'setSong.set.collaborators', 'setSong.slots.part']);
        $jamId = $slot->setSong->set->jam_id;

        return $slot->load(['person.attendances' => fn ($query) => $query->where('jam_id', $jamId)]);
    }

    public function isFree(): bool
    {
        return $this->person_id === null;
    }
}
