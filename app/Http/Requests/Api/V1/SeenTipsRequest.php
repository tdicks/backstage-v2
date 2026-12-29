<?php

namespace App\Http\Requests\Api\V1;

use App\Enums\TipPage;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** Marking one page's tips as seen. */
class SeenTipsRequest extends FormRequest
{
    /**
     * Anyone signed in may mark their own tips as seen.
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
            'page' => ['required', Rule::enum(TipPage::class)],
        ];
    }

    public function page(): TipPage
    {
        return TipPage::from((string) $this->validated('page'));
    }
}
