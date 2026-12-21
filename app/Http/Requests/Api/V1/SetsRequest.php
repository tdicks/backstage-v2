<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

/** Which sets the Sets page shows, and what someone typed to find one. */
class SetsRequest extends FormRequest
{
    /**
     * Anyone signed in may list sets; what each sees is decided by the controller.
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
            'filter' => ['sometimes', 'string', 'in:yours,planned,everyone,past'],
            'search' => ['sometimes', 'nullable', 'string', 'max:100'],
        ];
    }

    /** @return 'yours'|'planned'|'everyone'|'past' */
    public function filter(): string
    {
        return match ($this->validated('filter')) {
            'planned' => 'planned',
            'everyone' => 'everyone',
            'past' => 'past',
            default => 'yours',
        };
    }

    public function search(): string
    {
        return trim((string) $this->validated('search'));
    }
}
