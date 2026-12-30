<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

/** What someone typed to find a jam on Jams. */
class JamsRequest extends FormRequest
{
    /**
     * Anyone signed in may list jams.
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
            'search' => ['sometimes', 'nullable', 'string', 'max:100'],
        ];
    }

    public function search(): string
    {
        return trim((string) $this->validated('search'));
    }
}
