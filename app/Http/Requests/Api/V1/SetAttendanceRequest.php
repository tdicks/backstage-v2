<?php

namespace App\Http\Requests\Api\V1;

use App\Enums\AttendanceStatus;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** An answer to "Are you going?". */
class SetAttendanceRequest extends FormRequest
{
    /**
     * Whether the person may answer is decided by the action.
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
            'status' => ['required', Rule::enum(AttendanceStatus::class)->only([AttendanceStatus::Coming, AttendanceStatus::NotComing])],
            'arriving_at' => ['sometimes', 'nullable', 'date_format:H:i'],
        ];
    }

    /**
     * Roughly when they'll arrive, only when it was sent.
     *
     * @return array{arriving_at?: string|null}
     */
    public function arrival(): array
    {
        return $this->has('arriving_at') ? ['arriving_at' => $this->validated('arriving_at')] : [];
    }

    public function status(): AttendanceStatus
    {
        return AttendanceStatus::from((string) $this->validated('status'));
    }
}
