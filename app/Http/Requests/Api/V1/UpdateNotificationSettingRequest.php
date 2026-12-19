<?php

namespace App\Http\Requests\Api\V1;

use App\Enums\NoticeGroup;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** Turning one group of phone notifications on or off. */
class UpdateNotificationSettingRequest extends FormRequest
{
    /**
     * Anyone signed in may change their own settings.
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
            'group' => ['required', Rule::enum(NoticeGroup::class)],
            'phone' => ['required', 'boolean'],
        ];
    }

    public function group(): NoticeGroup
    {
        return NoticeGroup::from((string) $this->validated('group'));
    }
}
