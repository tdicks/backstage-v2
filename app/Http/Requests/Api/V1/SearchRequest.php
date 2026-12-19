<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

/** What someone typed to look something up. */
class SearchRequest extends FormRequest
{
    /**
     * Anyone signed in may search.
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
            'search' => ['required', 'string', 'max:100'],
        ];
    }

    public function search(): string
    {
        return trim((string) $this->validated('search'));
    }
}
