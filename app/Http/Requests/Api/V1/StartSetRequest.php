<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

/** A new set's name, written before it's started or planned. Left out, it's named after you. */
class StartSetRequest extends FormRequest
{
    /**
     * Whether the person may start it is decided by the action.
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
            'name' => ['sometimes', 'nullable', 'string', 'max:80'],
        ];
    }

    public function name(): ?string
    {
        $name = trim((string) $this->validated('name'));

        return $name === '' ? null : $name;
    }
}
