<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

/** Undo for marking a set as played: the set songs that marking ticked off. */
class SetNotPlayedRequest extends FormRequest
{
    /**
     * Who can change the running order is decided by the action.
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
            'set_song_ids' => ['present', 'array', 'max:200'],
            'set_song_ids.*' => ['integer'],
        ];
    }

    /** @return list<int> */
    public function setSongIds(): array
    {
        return array_values(array_map('intval', (array) $this->validated('set_song_ids')));
    }
}
