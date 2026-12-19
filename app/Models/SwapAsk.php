<?php

namespace App\Models;

use Database\Factories\SwapAskFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * A member asking for a part someone else holds ("Sam asked for your bass"). Nothing changes until
 * the holder answers: "Let Sam have it" moves the part, "Keep it" withdraws the ask. Several people
 * can ask for one part and the holder chooses. An ask only counts while `holder_person_id` is still
 * the slot's person, and until the set is played.
 */
class SwapAsk extends Model
{
    /** @use HasFactory<SwapAskFactory> */
    use HasFactory, SoftDeletes;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'accepted_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<Slot, $this> */
    public function slot(): BelongsTo
    {
        return $this->belongsTo(Slot::class);
    }

    /** Who's asking, and would get the part. @return BelongsTo<Person, $this> */
    public function person(): BelongsTo
    {
        return $this->belongsTo(Person::class);
    }

    /** Whose name was down when they asked. @return BelongsTo<Person, $this> */
    public function holder(): BelongsTo
    {
        return $this->belongsTo(Person::class, 'holder_person_id');
    }
}
