<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\ForgotPasswordRequest;
use App\Http\Requests\Api\V1\ResetPasswordRequest;
use App\Http\Resources\V1\MeResource;
use App\Models\User;
use App\Support\Sessions;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Password;
use Illuminate\Validation\ValidationException;

class PasswordResetController extends Controller
{
    /**
     * "Email me a link to log in": the link logs in on the way to choosing a password, for a
     * forgotten one or someone invited who never chose one. Answers the same whether or not the
     * account exists, so it can't be used to find out who's a member.
     */
    public function forgot(ForgotPasswordRequest $request): JsonResponse
    {
        $user = User::query()->whereRaw('lower(email) = ?', [$request->validated('email')])->first();

        if ($user !== null) {
            Password::broker()->sendResetLink(['email' => $user->email]);
        }

        return response()->json(['message' => 'If that email has an account, a link is on its way.'], 202);
    }

    /**
     * Chooses a new password from the emailed link, logs in here and out everywhere else. Tapping
     * the link proves the email, so it counts as confirmed too.
     */
    public function reset(ResetPasswordRequest $request, Sessions $sessions): MeResource
    {
        $user = User::query()->whereRaw('lower(email) = ?', [mb_strtolower((string) $request->validated('email'))])->first();

        if ($user === null || ! Password::broker()->tokenExists($user, (string) $request->validated('token'))) {
            throw ValidationException::withMessages(['token' => 'That link has run out.']);
        }

        Password::broker()->deleteToken($user);
        $user->password = (string) $request->validated('password');
        $user->email_verified_at ??= now();
        $sessions->keepOnly($request, $user);

        return new MeResource($user);
    }
}
