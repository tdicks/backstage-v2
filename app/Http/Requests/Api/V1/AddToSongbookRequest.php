<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

/** A song to write into the shared songbook, with its Deezer id and length when it came from there. */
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
            'deezer_id' => ['sometimes', 'nullable', 'string', 'max:30', 'regex:/^\d+$/'],
            'duration_seconds' => ['sometimes', 'nullable', 'integer', 'min:1', 'max:7200'],
        ];
    }
}
