<?php

namespace App\Http\Resources\V1;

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
     * @return array{id: int, text: string, bold: list<string>, jam_id: int|null, song_id: int|null, set_id: int|null, who: array{name: string, photo_url: string|null}|null, set: string|null, jam: string|null, is_your_set: bool, created_at: string}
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
            // The set's own page, for news about one set (not once it's deleted).
            'set_id' => $this->linkedSetId(),
            // Home's timeline (agreed 2026-12-29): who did it, as a face, and what it's about.
            'who' => $this->who(),
            'set' => $this->setName(),
            'jam' => isset($this->data['jam']) ? (string) $this->data['jam'] : null,
            'is_your_set' => $this->relationLoaded('aboutSet') && $this->aboutSet !== null && $this->aboutSet->owner_person_id === $this->person_id,
            'created_at' => $this->created_at->toIso8601String(),
        ];
    }

    /**
     * @return array{name: string, photo_url: string|null}|null
     */
    private function who(): ?array
    {
        $actor = $this->relationLoaded('actor') ? $this->actor : null;

        if ($actor !== null) {
            return ['name' => $actor->displayName(), 'photo_url' => $actor->isAnonymised() ? null : $actor->photoUrl()];
        }

        $name = $this->actorName();

        return $name === null ? null : ['name' => $name, 'photo_url' => null];
    }

    /** The set it's about: its own, or the one new set of a "New set at…" notice. */
    private function setName(): ?string
    {
        $sets = $this->data['sets'] ?? [];

        return match (true) {
            isset($this->data['set']) => (string) $this->data['set'],
            count($sets) === 1 => (string) $sets[0]['name'],
            default => null,
        };
    }
}
