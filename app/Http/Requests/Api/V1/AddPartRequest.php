<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** A part to add to a song: one from the list, or a name to write in. */
class AddPartRequest extends FormRequest
{
    /**
     * Whether the person may change the set is decided by the action.
     */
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
            'part_id' => ['required_without:name', 'nullable', 'integer', Rule::exists('parts', 'id')->where('is_active', true)],
            'name' => ['required_without:part_id', 'nullable', 'string', 'max:40'],
        ];
    }
}
