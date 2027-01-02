<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

/**
 * A free jam's name ("Birthday band", or empty for just "Free jam") and how long it's planned to
 * run: 5 to 60 minutes in fives, 15 to start (user decision 2027-01-02).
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
}
