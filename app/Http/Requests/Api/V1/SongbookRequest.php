<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** Which songbook songs to list: a tab, optionally what was typed, and their order. */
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
            'order' => ['sometimes', Rule::in(['az', 'artist', 'played', 'known'])],
            'page' => ['sometimes', 'integer', 'min:1'],
        ];
    }

    public function tab(): string
    {
        return (string) ($this->validated('tab') ?? 'all');
    }

    /** A–Z by title (the default), by artist, most performed first, or best known first. */
    public function order(): string
    {
        return (string) ($this->validated('order') ?? 'az');
    }

    public function search(): string
    {
        return trim((string) ($this->validated('search') ?? ''));
    }
}
