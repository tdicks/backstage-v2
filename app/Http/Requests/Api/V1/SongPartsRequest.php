<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

/** A list of parts for a song, in order: its usual parts, or the parts you can play on it. */
class SongPartsRequest extends FormRequest
{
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
            'part_ids' => ['present', 'array', 'max:20'],
            'part_ids.*' => ['integer', 'distinct', 'exists:parts,id'],
        ];
    }

    /** @return list<int> */
    public function partIds(): array
    {
        return array_values(array_map('intval', (array) $this->validated('part_ids')));
    }
}
