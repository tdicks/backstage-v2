<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

/** The jam's set ids in the order they play: every set on the jam, once each. */
class RunningOrderRequest extends FormRequest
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
            'set_ids' => ['required', 'array', 'max:100'],
            'set_ids.*' => ['integer', 'distinct'],
        ];
    }

    /** @return list<int> */
    public function setIds(): array
    {
        return array_values(array_map('intval', (array) $this->validated('set_ids')));
    }
}
