<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

/** A set's name or whether its sign-ups are open, sent with the set's version the person last saw. */
class UpdateSetRequest extends FormRequest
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
            'name' => ['sometimes', 'required', 'string', 'max:80'],
            'description' => ['sometimes', 'nullable', 'string', 'max:200'],
            'is_taking_names' => ['sometimes', 'boolean'],
        ];
    }

    public function version(): int
    {
        return (int) $this->validated('version');
    }

    /**
     * @return array{name?: string, description?: string|null, is_taking_names?: bool}
     */
    public function changes(): array
    {
        /** @var array{name?: string, description?: string|null, is_taking_names?: bool} */
        return collect($this->validated())->except('version')->all();
    }
}
