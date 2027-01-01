<?php

namespace App\Http\Resources\V1;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * An ask waiting on your answer: someone asking for your part (a swap ask), someone running a
 * set asking you to play (a slot ask), or a free part you said you're interested in (`free-part`,
 * whose `id` is the slot's and `from` null; `version` is for taking it; `is_still_free` when it was
 * already free when they said so). `would_free` is your parts on the song that clash with the
 * one you're asked to play: saying yes takes you off them ("keys").
 *
 * @property array{kind: string, id: int, slot_id: int, version: int, is_still_free?: bool, from: string|null, part: string, song: string, set_id: int, set: string, jam_id: int|null, jam: string|null, would_free: string|null} $resource
 */
class NeedsYouResource extends JsonResource
{
    /**
     * @return array{kind: 'swap-ask'|'slot-ask'|'free-part', id: int, slot_id: int, version: int, is_still_free: bool, from: string|null, part: string, song: string, set_id: int, set: string, jam_id: int|null, jam: string|null, would_free: string|null}
     */
    public function toArray(Request $request): array
    {
        return [
            'kind' => match ($this->resource['kind']) {
                'swap-ask' => 'swap-ask',
                'free-part' => 'free-part',
                default => 'slot-ask',
            },
            'id' => (int) $this->resource['id'],
            'slot_id' => (int) $this->resource['slot_id'],
            'version' => (int) $this->resource['version'],
            'is_still_free' => (bool) ($this->resource['is_still_free'] ?? false),
            'from' => $this->resource['from'] === null ? null : (string) $this->resource['from'],
            'part' => (string) $this->resource['part'],
            'song' => (string) $this->resource['song'],
            'set_id' => (int) $this->resource['set_id'],
            'set' => (string) $this->resource['set'],
            'jam_id' => $this->resource['jam_id'] === null ? null : (int) $this->resource['jam_id'],
            'jam' => $this->resource['jam'] === null ? null : (string) $this->resource['jam'],
            'would_free' => $this->resource['would_free'] ?? null,
        ];
    }
}
