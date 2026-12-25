<?php

namespace App\Http\Requests\Api\V1;

use Carbon\CarbonImmutable;
use Illuminate\Foundation\Http\FormRequest;

/** A set going back on stage as it was (Undo): `since` is when it first went on. */
class BackOnStageRequest extends FormRequest
{
    /**
     * Whether the person may do it is decided by the action.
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
            'since' => ['nullable', 'date', 'before_or_equal:now', 'after:-12 hours'],
        ];
    }

    public function since(): ?CarbonImmutable
    {
        $since = $this->validated('since');

        return $since === null ? null : CarbonImmutable::parse((string) $since);
    }
}
