<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** Which songbook songs to list: a tab, and optionally what was typed. */
class SongbookRequest extends FormRequest
{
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
            'tab' => ['sometimes', Rule::in(['all', 'standards', 'suggested', 'yours', 'tonight'])],
            'search' => ['sometimes', 'nullable', 'string', 'max:100'],
            'page' => ['sometimes', 'integer', 'min:1'],
        ];
    }

    public function tab(): string
    {
        return (string) ($this->validated('tab') ?? 'all');
    }

    public function search(): string
    {
        return trim((string) ($this->validated('search') ?? ''));
    }
}
