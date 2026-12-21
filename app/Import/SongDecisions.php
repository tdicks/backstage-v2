<?php

namespace App\Import;

use App\Enums\SongReviewDecision;
use App\Support\Songbook\SongNormaliser;
use Illuminate\Support\Facades\DB;
use stdClass;

/**
 * The `legacy_song_decisions` table: songbook review decisions, reused on every import run.
 * A decision is keyed by the v1 song's normalised title and artist. Merge and fix-title decisions
 * keep the title and artist to use (the songbook song to merge into, or the corrected one), so
 * they still work against a fresh database where song ids differ.
 */
class SongDecisions
{
    /** @var array<string, stdClass>|null every decision, loaded on first use */
    private ?array $all = null;

    public function __construct(private readonly SongNormaliser $normaliser) {}

    /** @return array{decision: SongReviewDecision, title: string|null, artist: string|null}|null */
    public function for(string $title, string $artist): ?array
    {
        $this->all ??= DB::table('legacy_song_decisions')->get()
            ->keyBy(fn (stdClass $row): string => "{$row->normalised_title}|{$row->normalised_artist}")
            ->all();
        $row = $this->all[$this->normaliser->title($title).'|'.$this->normaliser->artist($artist)] ?? null;

        if ($row === null) {
            return null;
        }

        return [
            'decision' => SongReviewDecision::from($row->decision),
            'title' => $row->title,
            'artist' => $row->artist,
        ];
    }

    /**
     * Saves (or replaces) the decision for a v1 song. For Merge, pass the songbook song's title and
     * artist; for FixTitle, the corrected ones; for KeepSeparate, neither.
     */
    public function decide(string $title, string $artist, SongReviewDecision $decision, ?string $useTitle = null, ?string $useArtist = null): void
    {
        $this->all = null;

        DB::table('legacy_song_decisions')->updateOrInsert(
            [
                'normalised_title' => $this->normaliser->title($title),
                'normalised_artist' => $this->normaliser->artist($artist),
            ],
            [
                'decision' => $decision->value,
                'title' => $decision === SongReviewDecision::KeepSeparate ? null : $useTitle,
                'artist' => $decision === SongReviewDecision::KeepSeparate ? null : $useArtist,
                'created_at' => now(),
                'updated_at' => now(),
            ],
        );
    }
}
