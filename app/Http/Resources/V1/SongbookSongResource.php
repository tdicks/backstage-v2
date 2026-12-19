<?php

namespace App\Http\Resources\V1;

use App\Models\Capability;
use App\Models\Song;
use App\Models\StandardSuggestion;
use App\Support\Songbook\StandardSuggestions;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Carbon;

/**
 * A song in the songbook list: how often it's been played, what you said you can play on it, and
 * (on the Suggested tab) who suggested it as a standard.
 *
 * @mixin Song
 */
class SongbookSongResource extends JsonResource
{
    /**
     * @return array{id: int, title: string, artist: string, is_standard: bool, played_count: int, last_played_at: string|null, your_parts: list<string>, suggestion: array{by: list<string>, by_backstage: bool, reason: string|null}|null}
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'title' => $this->title,
            'artist' => $this->artist,
            'is_standard' => $this->is_standard,
            'played_count' => (int) $this->played_count,
            'last_played_at' => $this->last_played_at === null ? null : Carbon::parse($this->last_played_at)->toIso8601String(),
            'your_parts' => $this->relationLoaded('capabilities')
                ? $this->capabilities->map(fn (Capability $capability): string => $capability->part->name)->values()->all()
                : [],
            'suggestion' => $this->relationLoaded('standardSuggestions') ? self::suggestion($this->standardSuggestions) : null,
        ];
    }

    /**
     * Who suggested the song, from its open suggestions.
     *
     * @param  iterable<StandardSuggestion>  $suggestions
     * @return array{by: list<string>, by_backstage: bool, reason: string|null}|null
     */
    public static function suggestion(iterable $suggestions): ?array
    {
        $suggestions = collect($suggestions);

        if ($suggestions->isEmpty()) {
            return null;
        }

        $backstage = $suggestions->first(fn (StandardSuggestion $suggestion): bool => $suggestion->isBackstages());

        return [
            'by' => $suggestions->reject(fn (StandardSuggestion $suggestion): bool => $suggestion->isBackstages())
                ->map(fn (StandardSuggestion $suggestion): string => $suggestion->person->displayName())
                ->values()
                ->all(),
            'by_backstage' => $backstage !== null,
            'reason' => $backstage !== null ? StandardSuggestions::reason((int) $backstage->jam_count) : null,
        ];
    }
}
