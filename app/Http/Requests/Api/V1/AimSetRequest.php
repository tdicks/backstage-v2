<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

/** Roughly when a set should go on, or null to stop aiming it. */
class AimSetRequest extends FormRequest
{
    /**
     * Whether the person may aim it is decided by the action.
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
            'aimed_at' => ['present', 'nullable', 'date_format:H:i'],
        ];
    }

    public function aimedAt(): ?string
    {
        $aimedAt = $this->validated('aimed_at');

        return $aimedAt === null ? null : (string) $aimedAt;
    }
}
