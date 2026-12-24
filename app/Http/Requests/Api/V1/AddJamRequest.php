<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

/** A new jam: a date is enough; the rest can be written in afterwards. */
class AddJamRequest extends FormRequest
{
    /**
     * Whether the person may add a jam is decided by the action.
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
            'starts_on' => ['required', 'date_format:Y-m-d'],
            'start_time' => ['nullable', 'date_format:H:i'],
            'end_time' => ['nullable', 'date_format:H:i'],
            'name' => ['nullable', 'string', 'max:120'],
            'venue_id' => ['nullable', 'integer', 'exists:venues,id'],
            'description' => ['nullable', 'string', 'max:2000'],
        ];
    }

    /**
     * @return array{starts_on: string, start_time?: string|null, end_time?: string|null, name?: string|null, venue_id?: int|null, description?: string|null}
     */
    public function details(): array
    {
        /** @var array{starts_on: string, start_time?: string|null, end_time?: string|null, name?: string|null, venue_id?: int|null, description?: string|null} */
        return $this->validated();
    }
}
