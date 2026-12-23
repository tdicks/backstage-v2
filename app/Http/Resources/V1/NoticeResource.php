<?php

namespace App\Http\Resources\V1;

use App\Enums\NoticeType;
use App\Models\Notice;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Something that changed, in sheet words: "Priya took you off keys on Valerie".
 *
 * @mixin Notice
 */
class NoticeResource extends JsonResource
{
    /**
     * @return array{id: int, text: string, bold: list<string>, jam_id: int|null, song_id: int|null, set_id: int|null, created_at: string}
     */
    public function toArray(Request $request): array
    {
        $bold = collect($this->type->boldWords($this->data))->map(fn (string $word): string => $word)->values()->all();

        return [
            'id' => $this->id,
            'text' => $this->text(),
            'bold' => $bold,
            'jam_id' => isset($this->data['jam_id']) ? (int) $this->data['jam_id'] : null,
            'song_id' => isset($this->data['song_id']) ? (int) $this->data['song_id'] : null,
            // A planned set's own page, for news about a set with no jam (not once it's rubbed out).
            'set_id' => ! isset($this->data['jam_id']) && isset($this->data['set_id']) && $this->type !== NoticeType::SetRubbedOut ? (int) $this->data['set_id'] : null,
            'created_at' => $this->created_at->toIso8601String(),
        ];
    }
}
