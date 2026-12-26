<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

class UpdateAboutYouRequest extends FormRequest
{
    public const int BIO_LENGTH = 300;

    /**
     * Your own bio and whether you show in People; the route needs you logged in.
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
            'bio' => ['sometimes', 'nullable', 'string', 'max:'.self::BIO_LENGTH],
            'show_in_people' => ['sometimes', 'boolean'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'bio.max' => 'Keep it to '.self::BIO_LENGTH.' characters.',
        ];
    }
}
