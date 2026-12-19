<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\UpdateEmailRequest;
use App\Http\Requests\Api\V1\UpdateMeRequest;
use App\Http\Requests\Api\V1\UpdatePasswordRequest;
use App\Http\Resources\V1\MeResource;
use App\Models\User;
use App\Notifications\Account\ConfirmNewEmail;
use App\Support\Sessions;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;

/** You › Your details: your name, email and password, and the "Confirm your email" link. */
class AccountController extends Controller
{
    /**
     * Changes the name you go by, on the sheet and everywhere else.
     */
    public function update(UpdateMeRequest $request): MeResource
    {
        /** @var User $user */
        $user = $request->user();

        DB::transaction(function () use ($user, $request): void {
            $user->forceFill(['name' => $request->validated('name')])->save();
            $user->loadMissing('person')->person->forceFill(['name' => $request->validated('name')])->save();
        });

        return new MeResource($user);
    }

    /**
     * Chooses or changes your password (after checking the current one, if there is one), and logs
     * out your other devices.
     */
    public function password(UpdatePasswordRequest $request, Sessions $sessions): MeResource
    {
        /** @var User $user */
        $user = $request->user();
        $user->password = (string) $request->validated('password');
        $sessions->keepOnly($request, $user);

        return new MeResource($user);
    }

    /**
     * Changes your email. Once confirmed, the new address only takes over when its link is
     * tapped. Not yet confirmed, it's a typo fix: the address changes and the link goes again.
     */
    public function email(UpdateEmailRequest $request): MeResource
    {
        /** @var User $user */
        $user = $request->user();
        $email = (string) $request->validated('email');

        if (! $user->isConfirmed()) {
            $user->forceFill(['email' => $email, 'pending_email' => null])->save();
            $user->sendEmailVerificationNotification();

            return new MeResource($user);
        }

        $user->forceFill(['pending_email' => $email])->save();
        Notification::route('mail', $email)->notify(new ConfirmNewEmail($user, $email));

        return new MeResource($user);
    }

    /**
     * Keeps your current email after all.
     */
    public function cancelEmail(Request $request): MeResource
    {
        /** @var User $user */
        $user = $request->user();
        $user->forceFill(['pending_email' => null])->save();

        return new MeResource($user);
    }

    /**
     * Sends the "Confirm your email" link again.
     */
    public function resendConfirmation(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        if (! $user->isConfirmed()) {
            $user->sendEmailVerificationNotification();
        }

        return response()->json(['message' => 'Sent.'], 202);
    }
}
