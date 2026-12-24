<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

/** A name for the free jam on stage ("Birthday song for Jo"), or null for just "Free jam". */
class NameFreeJamRequest extends FormRequest
{
    /**
     * Whether the person may name it is decided by the action.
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
            'name' => ['present', 'nullable', 'string', 'max:60'],
        ];
    }

    public function freeJamName(): ?string
    {
        $name = $this->validated('name');

        return $name === null ? null : (string) $name;
    }
}
