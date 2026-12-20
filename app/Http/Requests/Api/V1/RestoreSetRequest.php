<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

/** Undo for Not played after all: how the set, its songs and the running order were, as the reset said. */
class RestoreSetRequest extends FormRequest
{
    /**
     * Who can do this is decided by the action.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, array<int, string>>
     */
    public function rules(): array
    {
        return [
            'set' => ['required', 'array'],
            'set.played_at' => ['nullable', 'date'],
            'set.skipped_at' => ['nullable', 'date'],
            'songs' => ['present', 'array', 'max:200'],
            'songs.*.id' => ['required', 'integer'],
            'songs.*.played_at' => ['nullable', 'date'],
            'songs.*.skipped_at' => ['nullable', 'date'],
            'running_order' => ['present', 'array', 'max:200'],
            'running_order.*' => ['integer'],
        ];
    }

    /** @return array{set: array{played_at: ?string, skipped_at: ?string}, songs: list<array{id: int, played_at: ?string, skipped_at: ?string}>, running_order: list<int>} */
    public function was(): array
    {
        $at = fn (mixed $value): ?string => is_string($value) && $value !== '' ? $value : null;

        return [
            'set' => ['played_at' => $at($this->input('set.played_at')), 'skipped_at' => $at($this->input('set.skipped_at'))],
            'songs' => array_values(array_map(fn (array $song): array => [
                'id' => (int) $song['id'],
                'played_at' => $at($song['played_at'] ?? null),
                'skipped_at' => $at($song['skipped_at'] ?? null),
            ], (array) $this->validated('songs'))),
            'running_order' => array_values(array_map('intval', (array) $this->validated('running_order'))),
        ];
    }
}
