<?php

namespace App\Models;

use App\Support\Songbook\SongNormaliser;
use Database\Factories\SongFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * An entry in the one shared songbook. Every set song points at one of these; there are no
 * per-set copies. The normalised columns are kept up to date by the songbook normaliser whenever the
 * song is saved, and are what matching compares.
 */
#[Fillable(['title', 'artist', 'is_standard', 'duration_seconds', 'year', 'source', 'source_id'])]
class Song extends Model
{
    /** @use HasFactory<SongFactory> */
    use HasFactory;

    protected static function booted(): void
    {
        static::saving(function (Song $song): void {
            $normaliser = app(SongNormaliser::class);
            $song->normalised_title = $normaliser->title($song->title);
            $song->normalised_artist = $normaliser->artist($song->artist);

            // A song renamed is a different song to Deezer: check its year and genres again.
            if ($song->exists && $song->isDirty(['title', 'artist']) && ! $song->details_set_by_admin) {
                $song->details_checked_at = null;
            }
        });
    }

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'is_standard' => 'boolean',
            'duration_seconds' => 'integer',
            'year' => 'integer',
            'details_checked_at' => 'datetime',
            'details_set_by_admin' => 'boolean',
        ];
    }

    /**
     * Its genres, in order: from Deezer, or as an admin set them.
     *
     * @return BelongsToMany<Genre, $this>
     */
    public function genres(): BelongsToMany
    {
        return $this->belongsToMany(Genre::class)->withPivot('position')->orderByPivot('position')->withTimestamps();
    }

    /** @return BelongsTo<Person, $this> */
    public function addedBy(): BelongsTo
    {
        return $this->belongsTo(Person::class, 'added_by_person_id');
    }

    /**
     * The parts this song usually has, in order.
     *
     * @return BelongsToMany<Part, $this>
     */
    public function usualParts(): BelongsToMany
    {
        return $this->belongsToMany(Part::class, 'song_parts')->withPivot('position')->orderByPivot('position')->withTimestamps();
    }

    /**
     * "I can play this": who can play which part on this song.
     *
     * @return HasMany<Capability, $this>
     */
    public function capabilities(): HasMany
    {
        return $this->hasMany(Capability::class);
    }

    /** A lyrics search for this song. No key needed; nothing is fetched until someone taps it. */
    public function lyricsUrl(): string
    {
        return 'https://genius.com/search?'.http_build_query(['q' => "{$this->title} {$this->artist}"], '', '&', PHP_QUERY_RFC3986);
    }

    /** A Songsterr tab search for this song. */
    public function tabUrl(): string
    {
        return 'https://www.songsterr.com/?'.http_build_query(['pattern' => "{$this->title} {$this->artist}"], '', '&', PHP_QUERY_RFC3986);
    }

    /** A Spotify search for this song, to hear it (agreed 2026-12-21; other sites once lookups are configurable). */
    public function playUrl(): string
    {
        return 'https://open.spotify.com/search/'.rawurlencode("{$this->title} {$this->artist}");
    }

    /** @return HasMany<SetSong, $this> */
    public function setSongs(): HasMany
    {
        return $this->hasMany(SetSong::class);
    }

    /**
     * Adds `played_count` and `last_played_at`. Only songs ticked off as played count: a song can
     * go unplayed even when its set or jam is over.
     *
     * @param  Builder<Song>  $query
     */
    #[Scope]
    protected function withPlays(Builder $query): void
    {
        $played = fn ($setSongs) => $setSongs
            ->join('sets', 'sets.id', '=', 'set_songs.set_id')
            ->whereColumn('set_songs.song_id', 'songs.id')
            ->whereNotNull('set_songs.played_at')
            ->whereNull('set_songs.deleted_at')
            ->whereNull('sets.deleted_at');

        if ($query->getQuery()->columns === null) {
            $query->select('songs.*');
        }

        $query
            ->selectSub(fn ($sub) => $played($sub->from('set_songs')->selectRaw('count(*)')), 'played_count')
            ->selectSub(fn ($sub) => $played($sub->from('set_songs')->selectRaw('max(set_songs.played_at)')), 'last_played_at');
    }

    /** How many different jams this song was played at since then. */
    public function jamsPlayedAtSince(\DateTimeInterface $since): int
    {
        return $this->setSongs()
            ->join('sets', 'sets.id', '=', 'set_songs.set_id')
            ->whereNull('sets.deleted_at')
            ->whereNotNull('sets.jam_id')
            ->where('set_songs.played_at', '>=', $since)
            ->distinct()
            ->count('sets.jam_id');
    }
}
