<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

class UpdatePasswordRequest extends FormRequest
{
    /**
     * Your own password, after the current one if you have one.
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
            'current_password' => $this->user()?->hasPassword() ? ['required', 'string', 'current_password:web'] : ['nullable'],
            'password' => ['required', 'string', 'min:8'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'current_password.required' => 'Put your current password.',
            'current_password.current_password' => "That isn't your current password.",
            'password.required' => 'Choose a new password.',
            'password.min' => 'Use at least 8 characters.',
        ];
    }
}
