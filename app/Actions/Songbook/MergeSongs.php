<?php

namespace App\Actions\Songbook;

use App\Models\Song;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

/**
 * Back office › Songs › Merge: duplicates ("Valerie" and "Valerie (Live)") become the one kept.
 * Every set song and "I can play this" moves to it; it keeps its own usual parts (or takes the
 * first merged song's, if it has none), becomes a standard if any of them was one, and picks up a
 * Deezer link it was missing. The others are deleted: nothing points at them any more.
 */
class MergeSongs
{
    /**
     * @param  Collection<int, Song>  $merged
     */
    public function handle(Song $kept, Collection $merged): void
    {
        $merged = $merged->reject(fn (Song $song): bool => $song->is($kept))->values();

        if ($merged->isEmpty()) {
            throw new InvalidArgumentException('Pick at least one other song to merge.');
        }

        DB::transaction(function () use ($kept, $merged): void {
            $ids = $merged->map(fn (Song $song): int => $song->id)->all();

            DB::table('set_songs')->whereIn('song_id', $ids)->update(['song_id' => $kept->id, 'updated_at' => now()]);

            foreach (DB::table('capabilities')->whereIn('song_id', $ids)->get() as $row) {
                $duplicate = DB::table('capabilities')->where('song_id', $kept->id)->where('person_id', $row->person_id)->where('part_id', $row->part_id)->exists();
                $duplicate
                    ? DB::table('capabilities')->where('id', $row->id)->delete()
                    : DB::table('capabilities')->where('id', $row->id)->update(['song_id' => $kept->id]);
            }

            if (! DB::table('song_parts')->where('song_id', $kept->id)->exists()) {
                $donor = $merged->first(fn (Song $song): bool => DB::table('song_parts')->where('song_id', $song->id)->exists());

                if ($donor !== null) {
                    DB::table('song_parts')->where('song_id', $donor->id)->update(['song_id' => $kept->id]);
                }
            }

            // Year and genres: the kept song's own, else the first merged song that has them.
            if (! DB::table('genre_song')->where('song_id', $kept->id)->exists()) {
                $withGenres = $merged->first(fn (Song $song): bool => DB::table('genre_song')->where('song_id', $song->id)->exists());

                if ($withGenres !== null) {
                    DB::table('genre_song')->where('song_id', $withGenres->id)->update(['song_id' => $kept->id]);
                }
            }

            $kept->year ??= $merged->first(fn (Song $song): bool => $song->year !== null)?->year;

            $withLink = $merged->first(fn (Song $song): bool => $song->source !== null);
            $kept->forceFill([
                'is_standard' => $kept->is_standard || $merged->contains('is_standard', true),
                ...($kept->source === null && $withLink !== null ? $withLink->only(['source', 'source_id', 'duration_seconds']) : []),
            ])->save();

            DB::table('legacy_imports')->where('model_type', $kept->getMorphClass())->whereIn('model_id', $ids)->update(['model_id' => $kept->id]);
            Song::query()->whereKey($ids)->delete();
        });
    }
}
