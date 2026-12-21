<?php

namespace App\Http\Requests\Api\V1;

use App\Models\Jam;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

/** Deleting a jam can't be undone, so the admin types its name first. */
class DeleteJamRequest extends FormRequest
{
    /**
     * Whether the person may delete the jam is decided by the action.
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
            'name' => ['required', 'string'],
        ];
    }

    /**
     * @return array<int, callable(Validator): void>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                /** @var Jam $jam */
                $jam = $this->route('jam');

                if (mb_strtolower(trim((string) $this->input('name'))) !== mb_strtolower(trim($jam->name))) {
                    $validator->errors()->add('name', "Type the jam's name to delete this jam.");
                }
            },
        ];
    }
}
