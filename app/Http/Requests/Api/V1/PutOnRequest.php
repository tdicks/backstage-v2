<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Who to put on a part: a member or a guest already on the sheet (`person_id`), or a guest
 * written in by name (`guest_name`). Sent with the slot's version the person last saw.
 */
class PutOnRequest extends FormRequest
{
    /**
     * Whether the person may choose who plays is decided by the action.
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
            'version' => ['required', 'integer', 'min:1'],
            'person_id' => ['required_without:guest_name', 'prohibits:guest_name', 'integer', Rule::exists('people', 'id')],
            'guest_name' => ['required_without:person_id', 'string', 'max:60'],
        ];
    }

    public function version(): int
    {
        return (int) $this->validated('version');
    }

    public function guestName(): ?string
    {
        $name = $this->validated('guest_name');

        return $name === null ? null : trim((string) $name);
    }
}
