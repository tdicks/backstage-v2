<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\PushSubscriptionRequest;
use Illuminate\Http\Response;

class PushSubscriptionController extends Controller
{
    /**
     * Registers this phone for notifications (or refreshes it). A phone belongs to one account at
     * a time: signing in as someone else on it moves it to them.
     */
    public function store(PushSubscriptionRequest $request): Response
    {
        $request->user()->updatePushSubscription(
            (string) $request->validated('endpoint'),
            (string) $request->validated('keys.p256dh'),
            (string) $request->validated('keys.auth'),
            (string) ($request->validated('content_encoding') ?? 'aes128gcm'),
        );

        return response()->noContent();
    }

    /**
     * Stops notifications to this phone.
     */
    public function destroy(PushSubscriptionRequest $request): Response
    {
        $request->user()->deletePushSubscription((string) $request->validated('endpoint'));

        return response()->noContent();
    }
}
