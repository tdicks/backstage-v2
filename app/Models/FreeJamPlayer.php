<?php

namespace App\Models;

use Database\Factories\FreeJamPlayerFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Someone playing in a free jam (user decision 2027-01-02): a person from the app, told when it
 * goes on, or a name the host wrote in (`name`, for someone not in the app).
 */
class FreeJamPlayer extends Model
{
    /** @use HasFactory<FreeJamPlayerFactory> */
    use HasFactory;

    /** @return BelongsTo<Set, $this> */
    public function set(): BelongsTo
    {
        return $this->belongsTo(Set::class);
    }

    /** @return BelongsTo<Person, $this> */
    public function person(): BelongsTo
    {
        return $this->belongsTo(Person::class);
    }

    /** The person's name, or the written-in one. */
    public function displayName(): string
    {
        return $this->person !== null ? $this->person->name : (string) $this->name;
    }
}
