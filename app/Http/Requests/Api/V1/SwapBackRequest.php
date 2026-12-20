<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

/** Undo for a swap: the slot's version, and the parts the swap freed (from its `meta.freed`). */
class SwapBackRequest extends FormRequest
{
    /**
     * Whether the person may undo the swap is decided by the action.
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
            'freed' => ['present', 'array', 'max:20'],
            'freed.*' => ['integer'],
        ];
    }

    public function version(): int
    {
        return (int) $this->validated('version');
    }

    /** @return list<int> */
    public function freedIds(): array
    {
        return array_values(array_map('intval', $this->validated('freed')));
    }
}
