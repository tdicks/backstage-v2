<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

/** A guest's name, written in at the door. */
class WriteInGuestRequest extends FormRequest
{
    /**
     * Whether the person may write a guest in is decided by the action.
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
            'name' => ['required', 'string', 'max:60'],
        ];
    }

    public function name(): string
    {
        return trim((string) $this->validated('name'));
    }
}
