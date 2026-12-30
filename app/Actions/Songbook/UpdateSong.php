<?php

namespace App\Actions\Songbook;

use App\Models\Song;
use App\Models\User;
use App\Support\Songbook\SongNormaliser;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

/**
 * Whoever added a song, and admins, fix its title and artist and choose its usual parts (what a new
 * set starts with). A fix that turns it into a song already in the songbook is refused: that's a
 * merge, done in the back office.
 */
class UpdateSong
{
    public function __construct(private SongNormaliser $normaliser) {}

    /**
     * @param  array{title?: string, artist?: string}  $changes
     */
    public function handle(User $user, Song $song, array $changes): Song
    {
        Gate::forUser($user)->authorize('edit', $song);

        $song->fill($changes);
        $twin = Song::query()
            ->whereKeyNot($song->id)
            ->where('normalised_title', $this->normaliser->title($song->title))
            ->where('normalised_artist', $this->normaliser->artist($song->artist))
            ->first();

        if ($twin !== null) {
            throw ValidationException::withMessages([
                'title' => "“{$twin->title}” by {$twin->artist} is already in the songbook. An admin can merge the two.",
            ]);
        }

        $song->save();

        return $song;
    }

    /**
     * @param  list<int>  $partIds  in order
     */
    public function usualParts(User $user, Song $song, array $partIds): Song
    {
        Gate::forUser($user)->authorize('edit', $song);

        DB::transaction(fn () => $song->usualParts()->sync(collect($partIds)
            ->values()
            ->mapWithKeys(fn (int $id, int $index): array => [$id => ['position' => $index + 1]])
            ->all()));

        return $song;
    }

    /**
     * An admin's year and genres for a song. A change marks the song as set by an admin, so Deezer
     * never overwrites it; saving them unchanged leaves the song to Deezer.
     *
     * @param  list<string>  $genres  in order
     */
    public function details(User $user, Song $song, ?int $year, array $genres): Song
    {
        Gate::forUser($user)->authorize('edit', $song);

        $genres = array_values(array_filter(array_map('trim', $genres), fn (string $name): bool => $name !== ''));
        $isChanged = $year !== $song->year || $genres !== $song->genres()->pluck('name')->all();

        if (! $isChanged) {
            return $song;
        }

        DB::transaction(function () use ($song, $year, $genres): void {
            $song->forceFill(['year' => $year, 'details_set_by_admin' => true])->save();
            LookUpSongDetails::setGenres($song, $genres);
        });

        return $song->refresh();
    }
}
