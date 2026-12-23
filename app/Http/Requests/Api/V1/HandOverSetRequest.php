<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

/** Who a set is handed over to, and on Undo whether the person handing it back stays a collaborator. */
class HandOverSetRequest extends FormRequest
{
    /**
     * Whether the person may hand the set over is decided by the action.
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
            'person_id' => ['required', 'integer', 'exists:people,id'],
            'previous_owner_stays' => ['sometimes', 'boolean'],
            'undo' => ['sometimes', 'boolean'],
        ];
    }
}
