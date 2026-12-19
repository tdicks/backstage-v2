<?php

namespace App\Http\Requests\Api\V1;

use App\Models\User;
use Closure;
use Illuminate\Foundation\Http\FormRequest;

class RegisterRequest extends FormRequest
{
    /**
     * Anyone may join; rate limiting is applied on the route.
     */
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'name' => trim((string) $this->input('name')),
            'email' => mb_strtolower(trim((string) $this->input('email'))),
        ]);
    }

    /**
     * One account per email address, ignoring case.
     *
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:60'],
            'email' => [
                'required',
                'string',
                'email',
                'max:255',
                function (string $attribute, string $value, Closure $fail): void {
                    if (User::query()->whereRaw('lower(email) = ?', [$value])->exists()) {
                        $fail("There's already an account for {$value}.");
                    }
                },
            ],
            'password' => ['required', 'string', 'min:8'],
            'invite' => ['nullable', 'string', 'max:200'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'name.required' => 'Put the name people at the jam know you by.',
            'name.max' => 'Keep your name under 60 characters.',
            'email.required' => 'Put your email address.',
            'email.email' => "That doesn't look like an email address.",
            'password.required' => 'Choose a password.',
            'password.min' => 'Use at least 8 characters.',
        ];
    }
}
