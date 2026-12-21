<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

/** Every song on the set, in its new order. */
class ReorderSongsRequest extends FormRequest
{
    /**
     * Whether the person may change the set is decided by the action.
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
            'set_song_ids' => ['required', 'array', 'min:1'],
            'set_song_ids.*' => ['required', 'integer', 'distinct'],
            'undo' => ['sometimes', 'boolean'],
        ];
    }

    /**
     * @return list<int>
     */
    public function setSongIds(): array
    {
        return array_map(intval(...), array_values($this->validated('set_song_ids')));
    }
}
