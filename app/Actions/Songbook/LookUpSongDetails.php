<?php

namespace App\Actions\Songbook;

use App\Models\Genre;
use App\Models\Song;
use App\Models\User;
use App\Support\Songbook\Deezer;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Sleep;

/**
 * Fills in a song's year and genres from Deezer (agreed 2026-12-30), for every song whether added
 * from Deezer or written in. A song an admin has given details is left as they set it. A song
 * Deezer doesn't know is marked checked all the same, so it isn't asked about again; when Deezer
 * can't be reached nothing is marked, and the song is tried on a later run.
 */
class LookUpSongDetails
{
    /**
     * How many songs the daily run asks about (once a day, so an app that scales to zero can sleep;
     * user decision 2026-12-30). One song every half second is at most 8 Deezer calls a second,
     * inside its 50 every 5 seconds, so a run takes about 4 minutes.
     */
    public const int PER_RUN = 500;

    /** The pause between songs in a run, in milliseconds. */
    private const int PAUSE_MS = 500;

    public function __construct(private Deezer $deezer) {}

    /**
     * Songs never checked, oldest first, up to `PER_RUN`. Returns how many were checked; it stops
     * at the first song Deezer can't answer for.
     */
    public function next(int $limit = self::PER_RUN): int
    {
        /** @var Collection<int, Song> $songs */
        $songs = Song::query()
            ->whereNull('details_checked_at')
            ->where('details_set_by_admin', false)
            ->orderBy('id')
            ->limit($limit)
            ->get();
        $checked = 0;

        foreach ($songs as $index => $song) {
            if ($index > 0) {
                Sleep::for(self::PAUSE_MS)->milliseconds();
            }

            if (! $this->handle($song)) {
                break;
            }

            $checked++;
        }

        return $checked;
    }

    /** Asks Deezer about one song; false when Deezer couldn't be reached. */
    public function handle(Song $song): bool
    {
        if ($song->details_set_by_admin) {
            return true;
        }

        $details = $this->deezer->details($song->title, $song->artist);

        if ($details === null) {
            return false;
        }

        DB::transaction(function () use ($song, $details): void {
            $song->forceFill([
                'year' => $details['year'] ?? $song->year,
                'details_checked_at' => now(),
            ])->save();

            if ($details['genres'] !== []) {
                self::setGenres($song, $details['genres']);
            }
        });

        return true;
    }

    /**
     * An admin asks Deezer about one song now, from the back office (user decision 2026-12-31).
     * What Deezer says replaces the year and genres, even ones an admin set, and the song goes back
     * to Deezer; anything Deezer doesn't know is left as it is. Null when Deezer couldn't be reached.
     *
     * @return array{year: ?int, genres: list<string>}|null
     */
    public function now(User $user, Song $song): ?array
    {
        Gate::forUser($user)->authorize('edit', $song);

        $details = $this->deezer->details($song->title, $song->artist);

        if ($details === null) {
            return null;
        }

        $isKnown = $details['year'] !== null || $details['genres'] !== [];

        DB::transaction(function () use ($song, $details, $isKnown): void {
            $song->forceFill([
                'year' => $details['year'] ?? $song->year,
                'details_checked_at' => now(),
                'details_set_by_admin' => $isKnown ? false : $song->details_set_by_admin,
            ])->save();

            if ($details['genres'] !== []) {
                self::setGenres($song, $details['genres']);
            }
        });

        return $details;
    }

    /**
     * A song's genres by name, in order, adding any genre not seen before.
     *
     * @param  list<string>  $names
     */
    public static function setGenres(Song $song, array $names): void
    {
        $song->genres()->sync(collect($names)
            ->map(fn (string $name): string => trim($name))
            ->filter()
            ->unique(fn (string $name): string => mb_strtolower($name))
            ->values()
            ->mapWithKeys(fn (string $name, int $index): array => [Genre::query()->firstOrCreate(['name' => $name])->id => ['position' => $index + 1]])
            ->all());
    }
}
