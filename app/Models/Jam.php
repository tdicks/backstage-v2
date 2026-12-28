<?php

namespace App\Models;

use App\Enums\JamStatus;
use App\Models\Concerns\HasVersion;
use Database\Factories\JamFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasManyThrough;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Database\Query\Builder as QueryBuilder;
use Illuminate\Support\Facades\DB;

/** One night at a venue. A jam has one sheet: its sets, their songs and slots. */
#[Fillable(['name', 'starts_on', 'start_time', 'end_time', 'description', 'status', 'is_taking_names'])]
class Jam extends Model
{
    /** @use HasFactory<JamFactory> */
    use HasFactory, HasVersion, SoftDeletes;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'starts_on' => 'date',
            'status' => JamStatus::class,
            'is_taking_names' => 'boolean',
            'on_stage_set_id' => 'integer',
            'on_stage_at' => 'datetime',
            'free_jam_started_at' => 'datetime',
        ];
    }

    /** Whenever a different set goes on stage, or the stage clears, note when (see RunningOrder::now). */
    protected static function booted(): void
    {
        static::saving(function (Jam $jam): void {
            if ($jam->isDirty('on_stage_set_id') && ! $jam->isDirty('on_stage_at')) {
                $jam->on_stage_at = $jam->on_stage_set_id === null ? null : now();
            }
        });
    }

    /** @return BelongsTo<Person, $this> */
    public function host(): BelongsTo
    {
        return $this->belongsTo(Person::class, 'host_person_id');
    }

    /** @return BelongsTo<Venue, $this> */
    public function venue(): BelongsTo
    {
        return $this->belongsTo(Venue::class);
    }

    /**
     * The screen by the stage that shows this jam on its day (agreed 2026-12-26).
     *
     * @return BelongsTo<Display, $this>
     */
    public function display(): BelongsTo
    {
        return $this->belongsTo(Display::class);
    }

    /** The start time as people write it on a poster, e.g. "20:00". Null when not set. */
    public function startTimeForPeople(): ?string
    {
        return $this->start_time === null ? null : substr((string) $this->start_time, 0, 5);
    }

    /**
     * "tonight", or "today" for a jam starting before 17:00 (agreed 2026-12-28, mock-up
     * https://claude.ai/artifact/FyPpFnj3j6HqF1TA3TA87j). Jams with no start time are evening jams.
     *
     * @return 'tonight'|'today'
     */
    public function dayWord(): string
    {
        return $this->start_time !== null && substr((string) $this->start_time, 0, 5) < '17:00' ? 'today' : 'tonight';
    }

    /** The end time as people write it, e.g. "00:00". Earlier than the start means the next morning. Null when not set. */
    public function endTimeForPeople(): ?string
    {
        return $this->end_time === null ? null : substr((string) $this->end_time, 0, 5);
    }

    /** @return HasManyThrough<SetSong, Set, $this> */
    public function setSongs(): HasManyThrough
    {
        return $this->hasManyThrough(SetSong::class, Set::class);
    }

    /** @return HasMany<Set, $this> */
    public function sets(): HasMany
    {
        return $this->hasMany(Set::class)->orderBy('position')->chaperone('jam');
    }

    /**
     * The sets the host or an admin has featured, in running order, for share links and lists.
     *
     * @return HasMany<Set, $this>
     */
    public function featuredSets(): HasMany
    {
        return $this->hasMany(Set::class)->where('is_featured', true)->orderBy('position');
    }

    /** @return HasMany<Attendance, $this> */
    public function attendances(): HasMany
    {
        return $this->hasMany(Attendance::class);
    }

    /**
     * Adds `free_parts_count` (parts nobody's on or asked for, on sets taking names) and
     * `played_songs_count`, and loads the featured sets' names, for the Jams list and Home.
     *
     * @param  Builder<Jam>  $query
     */
    #[Scope]
    protected function withListCounts(Builder $query): void
    {
        $query->with('featuredSets:id,jam_id,name,position');
        $query->addSelect([
            'free_parts_count' => DB::table('slots')
                ->join('set_songs', 'set_songs.id', '=', 'slots.set_song_id')
                ->join('sets', 'sets.id', '=', 'set_songs.set_id')
                ->whereColumn('sets.jam_id', 'jams.id')
                ->where('sets.is_taking_names', true)
                ->whereNull(['slots.person_id', 'slots.deleted_at', 'set_songs.deleted_at', 'sets.deleted_at'])
                ->whereNotExists(fn (QueryBuilder $asks) => $asks->from('slot_asks')->whereColumn('slot_asks.slot_id', 'slots.id')->whereNull('slot_asks.deleted_at'))
                ->selectRaw('count(*)'),
            'played_songs_count' => DB::table('set_songs')
                ->join('sets', 'sets.id', '=', 'set_songs.set_id')
                ->whereColumn('sets.jam_id', 'jams.id')
                ->whereNotNull('set_songs.played_at')
                ->whereNull(['set_songs.deleted_at', 'sets.deleted_at'])
                ->selectRaw('count(*)'),
        ]);
    }

    /**
     * Loads everything a jam's sheet shows, as seen by one person: their own answer to "Are you
     * coming?" and everyone's answer on the slots.
     */
    public static function loadForSheet(Jam $jam, Person $viewer): Jam
    {
        return $jam->load([
            'host',
            'venue',
            'display',
            'attendances.person',
            'sets.owner',
            'sets.collaborators',
            'sets.setSongs.song',
            'sets.setSongs.slots.part',
            'sets.setSongs.slots.asks.person',
            'sets.setSongs.slots.asks.askedBy',
            'sets.setSongs.slots.swapAsks.person',
            'sets.setSongs.slots.person.attendances' => fn ($query) => $query->where('jam_id', $jam->id),
        ]);
    }

    public function isInSession(): bool
    {
        return $this->status === JamStatus::InSession;
    }
}
