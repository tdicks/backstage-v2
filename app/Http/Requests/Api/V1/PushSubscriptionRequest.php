<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

/** A phone's push subscription, as the browser's PushManager gives it. */
class PushSubscriptionRequest extends FormRequest
{
    /**
     * Anyone signed in may register their own phone.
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
            'endpoint' => ['required', 'string', 'url:https', 'max:500'],
            'keys.p256dh' => [$this->isMethod('DELETE') ? 'nullable' : 'required', 'string', 'max:255'],
            'keys.auth' => [$this->isMethod('DELETE') ? 'nullable' : 'required', 'string', 'max:255'],
            'content_encoding' => ['nullable', 'string', 'in:aesgcm,aes128gcm'],
        ];
    }
}
