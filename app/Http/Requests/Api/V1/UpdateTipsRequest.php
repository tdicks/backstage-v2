<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

/** Turning intro tips on or off: the answer to Home's question, or the switch in You › Preferences. */
class UpdateTipsRequest extends FormRequest
{
    /**
     * Anyone signed in may change their own settings.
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
            'on' => ['required', 'boolean'],
        ];
    }
}
