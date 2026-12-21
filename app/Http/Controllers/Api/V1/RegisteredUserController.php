<?php

namespace App\Http\Controllers\Api\V1;

use App\Actions\People\CreateAccount;
use App\Enums\NoticeType;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\RegisterRequest;
use App\Http\Resources\V1\MeResource;
use App\Support\Invites;
use App\Support\Notices;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\ValidationException;

class RegisteredUserController extends Controller
{
    /**
     * Join Backstage and log in on this device. On your own, the account can't do anything until
     * the emailed link is tapped. With a member's invite, it's straight in, with two weeks to
     * confirm, and the inviter is told.
     */
    public function store(RegisterRequest $request, CreateAccount $createAccount, Invites $invites, Notices $notices): JsonResponse
    {
        $invite = $request->validated('invite');
        $inviter = filled($invite) ? $invites->inviter((string) $invite) : null;

        if (filled($invite) && $inviter === null) {
            throw ValidationException::withMessages([
                'invite' => 'That invite has run out. Ask for a new one, or join without an invite and confirm your email first.',
            ]);
        }

        $user = $createAccount->handle(
            name: $request->validated('name'),
            email: $request->validated('email'),
            password: $request->validated('password') ?: null,
            invitedBy: $inviter,
        );

        $user->sendEmailVerificationNotification();

        if ($inviter !== null) {
            $notices->tell($inviter->person, NoticeType::JoinedWithInvite, NoticeType::JoinedWithInvite->value.':user:'.$user->id, [], $user->person);
        }

        Auth::guard('web')->login($user, remember: true);
        $request->session()->regenerate();

        return (new MeResource($user))->response()->setStatusCode(201);
    }
}
