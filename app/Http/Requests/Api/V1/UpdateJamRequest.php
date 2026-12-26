<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** One or more of a jam's lines, sent with the jam's version the admin last saw. */
class UpdateJamRequest extends FormRequest
{
    /**
     * Whether the person may change the jam is decided by the action.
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
            'name' => ['sometimes', 'required', 'string', 'max:120'],
            'starts_on' => ['sometimes', 'required', 'date_format:Y-m-d'],
            'start_time' => ['sometimes', 'nullable', 'date_format:H:i'],
            'end_time' => ['sometimes', 'nullable', 'date_format:H:i'],
            'venue_id' => ['sometimes', 'nullable', 'integer', 'exists:venues,id'],
            'display_id' => ['sometimes', 'nullable', 'integer', 'exists:displays,id'],
            'host_person_id' => ['sometimes', 'nullable', 'integer', Rule::exists('people', 'id')->whereNotNull('user_id')],
            'description' => ['sometimes', 'nullable', 'string', 'max:2000'],
            'is_taking_names' => ['sometimes', 'boolean'],
        ];
    }

    public function version(): int
    {
        return (int) $this->validated('version');
    }

    /**
     * @return array{name?: string, starts_on?: string, start_time?: string|null, end_time?: string|null, venue_id?: int|null, display_id?: int|null, host_person_id?: int|null, description?: string|null, is_taking_names?: bool}
     */
    public function changes(): array
    {
        /** @var array{name?: string, starts_on?: string, start_time?: string|null, end_time?: string|null, venue_id?: int|null, display_id?: int|null, host_person_id?: int|null, description?: string|null, is_taking_names?: bool} */
        return collect($this->validated())->except('version')->all();
    }
}
