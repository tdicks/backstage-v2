<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

/** A song's note on its set. Empty rubs it out. */
class UpdateSetSongRequest extends FormRequest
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
            'note' => ['present', 'nullable', 'string', 'max:120'],
        ];
    }
}
