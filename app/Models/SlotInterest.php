<?php

namespace App\Models;

use Database\Factories\SlotInterestFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * "I'm interested" in a part (agreed 2026-12-21, refreshed 2027-01-01): a member saying they might
 * play it, for that song at that jam only. Everyone can see who's interested. Taking the part
 * clears it; until then nothing changes hands.
 */
class SlotInterest extends Model
{
    /** @use HasFactory<SlotInterestFactory> */
    use HasFactory;

    /** @return BelongsTo<Slot, $this> */
    public function slot(): BelongsTo
    {
        return $this->belongsTo(Slot::class);
    }

    /** @return BelongsTo<Person, $this> */
    public function person(): BelongsTo
    {
        return $this->belongsTo(Person::class);
    }
}
