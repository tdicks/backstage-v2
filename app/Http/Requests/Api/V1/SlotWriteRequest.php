<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

/** A change to one slot, sent with the slot's version the person last saw. */
class SlotWriteRequest extends FormRequest
{
    /**
     * Whether the person may make the change is decided by the action.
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
            'version' => ['required', 'integer', 'min:1'],
        ];
    }

    public function version(): int
    {
        return (int) $this->validated('version');
    }
}
