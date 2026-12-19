<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

/** A song to write into the shared songbook. */
class AddToSongbookRequest extends FormRequest
{
    /**
     * Anyone with an account may add to the songbook.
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
            'title' => ['required', 'string', 'max:200'],
            'artist' => ['required', 'string', 'max:200'],
        ];
    }
}
