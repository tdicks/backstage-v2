<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

/** The jam a planned set goes on. */
class PutSetOnJamRequest extends FormRequest
{
    /**
     * Whether the person may put it there is decided by the action.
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
            'jam_id' => ['required', 'integer', 'exists:jams,id'],
        ];
    }
}
