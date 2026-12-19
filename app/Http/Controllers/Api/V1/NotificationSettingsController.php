<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\NoticeGroup;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\UpdateNotificationSettingRequest;
use App\Http\Resources\V1\NotificationSettingResource;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class NotificationSettingsController extends Controller
{
    /**
     * You › Notifications: each group and whether it goes to your phone, plus the key a phone
     * needs to sign up for notifications (null until the server has one).
     */
    public function show(Request $request): AnonymousResourceCollection
    {
        return $this->settings();
    }

    /**
     * Turns one group of phone notifications on or off.
     */
    public function update(UpdateNotificationSettingRequest $request): AnonymousResourceCollection
    {
        $request->user()->setOnPhone($request->group(), (bool) $request->validated('phone'));

        return $this->settings();
    }

    private function settings(): AnonymousResourceCollection
    {
        $publicKey = config('webpush.vapid.public_key');

        return NotificationSettingResource::collection(NoticeGroup::cases())
            ->additional(['meta' => ['push_public_key' => is_string($publicKey) && $publicKey !== '' ? $publicKey : null]]);
    }
}
