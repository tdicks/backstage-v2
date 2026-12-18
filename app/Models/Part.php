<?php

namespace App\Models;

use Database\Factories\PartFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

/**
 * Something someone plays on a song: vocals, bass, drums. Some parts can't be played together by
 * one person on the same song (e.g. drums and lead vocals); those pairs are the conflicts.
 */
#[Fillable(['key', 'name', 'position', 'is_active'])]
class Part extends Model
{
    /** @use HasFactory<PartFactory> */
    use HasFactory;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'position' => 'integer',
            'is_active' => 'boolean',
        ];
    }

    /** @return BelongsToMany<Part, $this> */
    public function conflicts(): BelongsToMany
    {
        return $this->belongsToMany(Part::class, 'part_conflicts', 'part_id', 'conflicting_part_id')->withTimestamps();
    }
}
