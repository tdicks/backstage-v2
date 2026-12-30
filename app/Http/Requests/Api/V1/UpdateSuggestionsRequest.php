<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

/** Suggestions from what you've played on or off, in You › Preferences. */
class UpdateSuggestionsRequest extends FormRequest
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
