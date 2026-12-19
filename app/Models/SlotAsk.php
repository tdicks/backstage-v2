<?php

namespace App\Models;

use Database\Factories\SlotAskFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * A member asked to play a part by someone running the set. The part is held while anyone's
 * deciding; the first to say "I'm in" gets it and the other asks are withdrawn. Withdrawn and
 * declined asks are soft deleted so "Stop asking Jo" can be undone.
 */
class SlotAsk extends Model
{
    /** @use HasFactory<SlotAskFactory> */
    use HasFactory, SoftDeletes;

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

    /** @return BelongsTo<Person, $this> */
    public function askedBy(): BelongsTo
    {
        return $this->belongsTo(Person::class, 'asked_by_person_id');
    }
}
