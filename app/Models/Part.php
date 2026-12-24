<?php

namespace App\Models;

use Database\Factories\PartFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\DB;

/**
 * Something someone plays on a song: vocals, bass, drums. Standard parts are the common set used
 * by song templates and highlighting; set owners can write in others ("Sax"), which join the
 * shared list. Some parts can't be played by one person on the same song; those pairs are the
 * conflicts. A part can have a short name ("Lead Gtr") for the sheet's notes and other tight spots.
 */
#[Fillable(['key', 'name', 'short_name', 'position', 'setup_seconds', 'clear_seconds', 'is_standard', 'is_default', 'is_active'])]
class Part extends Model
{
    /**
     * A new part's changeover times, until an admin sets them: a minute to set up, nothing to clear.
     *
     * @var array<string, int>
     */
    protected $attributes = [
        'setup_seconds' => 60,
        'clear_seconds' => 0,
    ];

    /** @use HasFactory<PartFactory> */
    use HasFactory;

    /** About as many capitals as fit on one line of a note on a 375px phone (82px). */
    public const SHORT_NAME_MAX = 10;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'position' => 'integer',
            'setup_seconds' => 'integer',
            'clear_seconds' => 'integer',
            'is_standard' => 'boolean',
            'is_default' => 'boolean',
            'clashes_reviewed_at' => 'datetime',
            'is_active' => 'boolean',
        ];
    }

    /**
     * Parts going by this name, as their name or their short name, ignoring capitals only. The
     * database narrows it down, then the names are compared here: MySQL's utf8mb4_unicode_ci weighs
     * every emoji the same, so "Lead 🎸" would otherwise match "Lead 🎤".
     *
     * @return Collection<int, Part>
     */
    public static function named(string $name): Collection
    {
        $lower = mb_strtolower($name);

        return self::query()
            ->where(fn (Builder $query) => $query->whereRaw('lower(name) = ?', [$lower])->orWhereRaw('lower(short_name) = ?', [$lower]))
            ->get()
            ->filter(fn (Part $part): bool => mb_strtolower($part->name) === $lower || mb_strtolower((string) $part->short_name) === $lower)
            ->sortByDesc(fn (Part $part): bool => mb_strtolower($part->name) === $lower)
            ->values();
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

    /**
     * Parts still in use whose clashes nobody has looked at: none set, and never saved in the back
     * office (a written-in part starts like this).
     *
     * @param  Builder<Part>  $query
     */
    #[Scope]
    protected function clashesToCheck(Builder $query): void
    {
        $query->where('is_active', true)
            ->whereNull('clashes_reviewed_at')
            ->whereNotExists(fn ($conflicts) => $conflicts->from('part_conflicts')
                ->where(fn ($pair) => $pair->whereColumn('part_conflicts.part_id', 'parts.id')->orWhereColumn('part_conflicts.conflicting_part_id', 'parts.id')));
    }

    /** @return HasMany<Slot, $this> */
    public function slots(): HasMany
    {
        return $this->hasMany(Slot::class);
    }

    /**
     * The part this one was merged into (back office), if it was.
     *
     * @return BelongsTo<Part, $this>
     */
    public function mergedInto(): BelongsTo
    {
        return $this->belongsTo(Part::class, 'merged_into_part_id');
    }

    /**
     * The parts one person can't play alongside this one on the same song, whichever way round the
     * pair was stored.
     *
     * @return list<int>
     */
    public function clashIds(): array
    {
        return DB::table('part_conflicts')->where('part_id', $this->id)->pluck('conflicting_part_id')
            ->merge(DB::table('part_conflicts')->where('conflicting_part_id', $this->id)->pluck('part_id'))
            ->map(fn (mixed $id): int => (int) $id)
            ->unique()
            ->values()
            ->all();
    }

    /**
     * Replaces this part's clashes (stored one way round; read both ways).
     *
     * @param  list<int>  $partIds
     */
    public function setClashes(array $partIds): void
    {
        DB::transaction(function () use ($partIds): void {
            DB::table('part_conflicts')->where('part_id', $this->id)->orWhere('conflicting_part_id', $this->id)->delete();
            DB::table('part_conflicts')->insert(collect($partIds)
                ->reject(fn (int $id): bool => $id === $this->id)
                ->unique()
                ->map(fn (int $id): array => ['part_id' => $this->id, 'conflicting_part_id' => $id, 'created_at' => now(), 'updated_at' => now()])
                ->values()
                ->all());
        });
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
