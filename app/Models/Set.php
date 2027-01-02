<?php

namespace App\Models;

use App\Enums\JamStatus;
use App\Models\Concerns\HasVersion;
use Database\Factories\SetFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * A group of songs run by one person. On a jam's sheet, or on no jam yet (planned in advance).
 * Collaborators are deputies: songs, parts, slots and asks, but not the set's name or settings.
 * A free jam (user decision 2027-01-02) is a set the host adds to the running order with a length
 * (`free_jam_minutes`) and no songs: people play something they sorted out between themselves.
 */
#[Fillable(['name', 'description', 'position', 'is_featured', 'is_taking_names', 'is_looking_for_performers', 'anyone_can_take', 'takes_song_asks', 'played_at'])]
class Set extends Model
{
    /** @use HasFactory<SetFactory> */
    use HasFactory, HasVersion, SoftDeletes;

    /**
     * Where the set plays on the night (null: after the ones placed, in sheet order), and whether
     * it was skipped tonight.
     *
     * @var array<string, mixed>
     */
    protected $attributes = [
        'running_order' => null,
        'skipped_at' => null,
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'position' => 'integer',
            'running_order' => 'integer',
            'unscheduled_from_jam_id' => 'integer',
            'skipped_at' => 'datetime',
            'is_featured' => 'boolean',
            'is_taking_names' => 'boolean',
            'is_looking_for_performers' => 'boolean',
            'anyone_can_take' => 'boolean',
            'takes_song_asks' => 'boolean',
            'played_at' => 'datetime',
            'free_jam_minutes' => 'integer',
            'started_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<Jam, $this> */
    public function jam(): BelongsTo
    {
        return $this->belongsTo(Jam::class);
    }

    /** @return BelongsTo<Person, $this> */
    public function owner(): BelongsTo
    {
        return $this->belongsTo(Person::class, 'owner_person_id');
    }

    /** @return BelongsToMany<Person, $this> */
    public function collaborators(): BelongsToMany
    {
        return $this->belongsToMany(Person::class, 'set_collaborators')->withTimestamps();
    }

    /** @return HasMany<FreeJamPlayer, $this> */
    public function freeJamPlayers(): HasMany
    {
        return $this->hasMany(FreeJamPlayer::class)->orderBy('position');
    }

    /** @return HasMany<SetSong, $this> */
    public function setSongs(): HasMany
    {
        return $this->hasMany(SetSong::class)->orderBy('position')->chaperone('set');
    }

    /**
     * Loads everything a set shows on a sheet, as one person sees it: who runs it, its songs, their
     * slots, and everyone's answer to "Are you going?" for the set's jam.
     */
    public static function loadForSheet(Set $set, Person $viewer): Set
    {
        return $set->load([
            'jam',
            'owner',
            'collaborators',
            'freeJamPlayers.person',
            'setSongs.song',
            'setSongs.slots.part',
            'setSongs.slots.asks.person',
            'setSongs.slots.asks.askedBy',
            'setSongs.slots.swapAsks.person',
            'setSongs.slots.interests.person',
            'setSongs.slots.person.attendances' => fn ($query) => $query->where('jam_id', $set->jam_id),
        ]);
    }

    public function isPlanned(): bool
    {
        return $this->jam_id === null;
    }

    public function isFreeJam(): bool
    {
        return $this->free_jam_minutes !== null;
    }

    /** How long a finished free jam ran, in minutes: from going on stage to Finished. */
    public function ranMinutes(): ?int
    {
        if ($this->started_at === null || $this->played_at === null) {
            return null;
        }

        return max(1, (int) round($this->started_at->diffInSeconds($this->played_at) / 60));
    }

    /**
     * Sets of songs, leaving out free jams: for lists of sets people sign up to, search and Home.
     *
     * @param  Builder<Set>  $query
     */
    #[Scope]
    protected function ofSongs(Builder $query): void
    {
        $query->whereNull('free_jam_minutes');
    }

    /** The set has been played, or its jam is over. Needs `jam` loaded. */
    public function isPlayed(): bool
    {
        return $this->played_at !== null || $this->jam?->status === JamStatus::Finished;
    }
}
