<?php

namespace App\Http\Resources\V1;

use App\Models\SetSong;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A song in a set, with its slots in order.
 *
 * @mixin SetSong
 */
class SetSongResource extends JsonResource
{
    /**
     * @return array{id: int, song_id: int, title: string, artist: string, note: string|null, lyrics_url: string, tab_url: string, play_url: string, played_at: string|null, is_skipped: bool, slots: AnonymousResourceCollection<int, SlotResource>}
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'song_id' => $this->song_id,
            'title' => $this->song->title,
            'artist' => $this->song->artist,
            'note' => $this->notes,
            'lyrics_url' => $this->song->lyricsUrl(),
            'play_url' => $this->song->playUrl(),
            'tab_url' => $this->song->tabUrl(),
            'played_at' => $this->played_at?->toIso8601String(),
            'is_skipped' => $this->skipped_at !== null,
            'slots' => SlotResource::collection($this->slots),
        ];
    }
}
