<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateMyPartsRequest extends FormRequest
{
    /**
     * Your own parts; the route needs you logged in.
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
            'part_ids' => ['present', 'array', 'max:20'],
            'part_ids.*' => ['integer', 'distinct', Rule::exists('parts', 'id')->where('is_active', true)],
        ];
    }
}
