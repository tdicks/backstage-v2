<?php

namespace App\Http\Requests\Api\V1;

use App\Enums\AttendanceStatus;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** An answer to "Are you coming?". */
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
        ];
    }

    public function status(): AttendanceStatus
    {
        return AttendanceStatus::from((string) $this->validated('status'));
    }
}
