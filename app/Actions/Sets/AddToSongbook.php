<?php

namespace App\Actions\Sets;

use App\Models\Song;
use App\Models\User;
use App\Support\Songbook\SongNormaliser;
use Illuminate\Support\Facades\DB;

/**
 * Writes a new song into the shared songbook, starting with vocals, guitar, bass and drums. A song
 * that's already there (the same once normalised) is reused, never doubled.
 */
class AddToSongbook
{
    public function __construct(private SongNormaliser $normaliser) {}

    public function handle(User $user, string $title, string $artist): Song
    {
        $existing = Song::query()
            ->where('normalised_title', $this->normaliser->title($title))
            ->where('normalised_artist', $this->normaliser->artist($artist))
            ->first();

        if ($existing !== null) {
            return $existing;
        }

        return DB::transaction(function () use ($user, $title, $artist): Song {
            $song = new Song;
            $song->forceFill([
                'title' => $this->normaliser->displayTitle(trim($title)),
                'artist' => trim($artist),
                'is_standard' => false,
                'added_by_person_id' => $user->person->id,
            ])->save();

            $song->usualParts()->attach(
                AddSong::defaultParts()->values()->mapWithKeys(fn ($part, int $index): array => [$part->id => ['position' => $index + 1]])->all(),
            );

            return $song;
        });
    }
}
