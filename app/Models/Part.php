<?php

namespace App\Models;

use Database\Factories\PartFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Support\Facades\DB;

/**
 * Something someone plays on a song: vocals, bass, drums. Standard parts are the common set used
 * by song templates and highlighting; set owners can write in others ("Sax"), which join the
 * shared list. Some parts can't be played by one person on the same song; those pairs are the
 * conflicts.
 */
#[Fillable(['key', 'name', 'position', 'is_standard', 'is_active'])]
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
            'is_standard' => 'boolean',
            'is_active' => 'boolean',
        ];
    }

    /** @return BelongsTo<Person, $this> */
    public function addedBy(): BelongsTo
    {
        return $this->belongsTo(Person::class, 'added_by_person_id');
    }

    /**
     * People who say they play this (You › What you play).
     *
     * @return BelongsToMany<Person, $this>
     */
    public function players(): BelongsToMany
    {
        return $this->belongsToMany(Person::class, 'person_parts')->withTimestamps();
    }

    /** @return BelongsToMany<Part, $this> */
    public function conflicts(): BelongsToMany
    {
        return $this->belongsToMany(Part::class, 'part_conflicts', 'part_id', 'conflicting_part_id')->withTimestamps();
    }

    /**
     * Which parts can't be combined on one song, both ways round: part id => ids it clashes with.
     *
     * @return array<int, list<int>>
     */
    public static function conflictMap(): array
    {
        return once(function (): array {
            $map = [];

            foreach (DB::table('part_conflicts')->get(['part_id', 'conflicting_part_id']) as $row) {
                $map[(int) $row->part_id][] = (int) $row->conflicting_part_id;
                $map[(int) $row->conflicting_part_id][] = (int) $row->part_id;
            }

            return $map;
        });
    }
}
