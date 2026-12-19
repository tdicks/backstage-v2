<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

/** Next song, Skip or ending a set: `from` is the set song the person saw on now. */
class MoveOnRequest extends FormRequest
{
    /**
     * Who can move the jam on is decided by the action.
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
            'from' => ['required', 'integer'],
        ];
    }
}
