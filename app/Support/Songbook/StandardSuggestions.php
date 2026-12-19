<?php

namespace App\Support\Songbook;

use App\Models\Song;
use App\Models\StandardSuggestion;

/**
 * Backstage suggests a song as a standard itself once it has been played at enough different jams
 * in the last year (3, agreed 2026-12-19). It waits while the song has any open suggestion, and
 * after "Not now" it only suggests again once the song has been played at more jams than then.
 */
class StandardSuggestions
{
    public const int JamsNeeded = 3;

    /** Checks one song, e.g. after one of its plays was ticked off. Returns the new suggestion, if any. */
    public function check(Song $song): ?StandardSuggestion
    {
        if ($song->is_standard || $song->standardSuggestions()->open()->exists()) {
            return null;
        }

        $jams = $song->jamsPlayedAtSince(now()->subYear());
        $lastTime = $song->standardSuggestions()->whereNull('person_id')->latest('id')->value('jam_count');

        if ($jams < self::JamsNeeded || ($lastTime !== null && $jams <= $lastTime)) {
            return null;
        }

        return $song->standardSuggestions()->create(['person_id' => null, 'jam_count' => $jams]);
    }

    /** Checks every song played in the last year that isn't a standard. */
    public function checkAll(): int
    {
        return Song::query()
            ->where('is_standard', false)
            ->whereHas('setSongs', fn ($setSongs) => $setSongs->where('played_at', '>=', now()->subYear()))
            ->get()
            ->filter(fn (Song $song): bool => $this->check($song) !== null)
            ->count();
    }

    /** "Played at 4 jams in the last year". */
    public static function reason(int $jams): string
    {
        return "Played at {$jams} jams in the last year";
    }
}
