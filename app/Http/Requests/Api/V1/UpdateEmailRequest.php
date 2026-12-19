<?php

namespace App\Http\Requests\Api\V1;

use App\Models\User;
use Closure;
use Illuminate\Foundation\Http\FormRequest;

class UpdateEmailRequest extends FormRequest
{
    /**
     * Your own email.
     */
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $this->merge(['email' => mb_strtolower(trim((string) $this->input('email')))]);
    }

    /**
     * One account per email address, ignoring case.
     *
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'email' => [
                'required',
                'string',
                'email',
                'max:255',
                function (string $attribute, string $value, Closure $fail): void {
                    if (mb_strtolower((string) $this->user()?->email) === $value) {
                        $fail("That's already your email.");
                    } elseif (User::query()->whereRaw('lower(email) = ?', [$value])->exists()) {
                        $fail("There's already an account for {$value}.");
                    }
                },
            ],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'email.required' => 'Put your email address.',
            'email.email' => "That doesn't look like an email address.",
        ];
    }
}
