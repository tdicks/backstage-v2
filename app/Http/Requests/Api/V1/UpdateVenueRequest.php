<?php

namespace App\Http\Requests\Api\V1;

use App\Models\Venue;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** A fix to a venue's name or address. */
class UpdateVenueRequest extends FormRequest
{
    /**
     * Whether the person may change venues is decided by the action.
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
        /** @var Venue $venue */
        $venue = $this->route('venue');

        return [
            'name' => ['sometimes', 'required', 'string', 'max:120', Rule::unique('venues', 'name')->ignore($venue->id)],
            'address' => ['sometimes', 'nullable', 'string', 'max:255'],
        ];
    }

    /**
     * @return array{name?: string, address?: string|null}
     */
    public function changes(): array
    {
        /** @var array{name?: string, address?: string|null} */
        return $this->validated();
    }
}
