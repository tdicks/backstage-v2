<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

/**
 * A free jam's name ("Birthday band", or empty for just "Free jam") and how long it's planned to
 * run: 5 to 60 minutes in fives, 15 to start (user decision 2027-01-02). Optional: a description
 * everyone sees, notes for the host and admins, and who's playing, each a person from the app or
 * a written-in name, up to 12.
 */
class FreeJamRequest extends FormRequest
{
    /**
     * Whether the person may add or change it is decided by the action.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'name' => ['present', 'nullable', 'string', 'max:60'],
            'minutes' => ['required', 'integer', 'min:5', 'max:60', 'multiple_of:5'],
            'description' => ['sometimes', 'nullable', 'string', 'max:140'],
            'notes' => ['sometimes', 'nullable', 'string', 'max:500'],
            'players' => ['sometimes', 'array', 'max:12'],
            'players.*.person_id' => ['nullable', 'integer', 'exists:people,id', 'required_without:players.*.name', 'distinct'],
            'players.*.name' => ['nullable', 'string', 'max:60', 'required_without:players.*.person_id'],
            // From the empty stage: on now, not at the end of the order.
            'start' => ['sometimes', 'boolean'],
        ];
    }

    public function freeJamName(): string
    {
        $name = trim((string) $this->validated('name'));

        return $name === '' ? 'Free jam' : $name;
    }

    public function startsNow(): bool
    {
        return $this->boolean('start');
    }

    public function minutes(): int
    {
        return (int) $this->validated('minutes');
    }

    /**
     * Everything the form sends, tidied: empty text is null.
     *
     * @return array{name: string, minutes: int, description: string|null, notes: string|null, players: list<array{person_id: int|null, name: string|null}>}
     */
    public function details(): array
    {
        $text = fn (string $key): ?string => trim((string) $this->validated($key)) === '' ? null : trim((string) $this->validated($key));

        return [
            'name' => $this->freeJamName(),
            'minutes' => $this->minutes(),
            'description' => $text('description'),
            'notes' => $text('notes'),
            'players' => collect($this->validated('players', []))
                ->map(fn (array $player): array => [
                    'person_id' => isset($player['person_id']) ? (int) $player['person_id'] : null,
                    'name' => isset($player['person_id']) ? null : trim((string) $player['name']),
                ])
                ->values()
                ->all(),
        ];
    }
}
