<?php

namespace App\Http\Requests\Api\V1;

use Carbon\CarbonImmutable;
use Illuminate\Foundation\Http\FormRequest;

/** A free jam going on, optionally named; `since` is only for Undo of ending one. */
class StartFreeJamRequest extends FormRequest
{
    /**
     * Whether the person may start it is decided by the action.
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
            'name' => ['nullable', 'string', 'max:60'],
            'since' => ['nullable', 'date', 'before_or_equal:now', 'after:-12 hours'],
        ];
    }

    public function freeJamName(): ?string
    {
        $name = $this->validated('name');

        return $name === null ? null : (string) $name;
    }

    public function since(): ?CarbonImmutable
    {
        $since = $this->validated('since');

        return $since === null ? null : CarbonImmutable::parse((string) $since);
    }
}
