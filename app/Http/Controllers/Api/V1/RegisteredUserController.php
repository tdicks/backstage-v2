<?php

namespace App\Http\Controllers\Api\V1;

use App\Actions\People\CreateAccount;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\RegisterRequest;
use App\Http\Resources\V1\MeResource;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Auth;

class RegisteredUserController extends Controller
{
    /**
     * Join Backstage: creates an ordinary member account and logs in on this device straight away.
     * No email confirmation yet (it comes with email sending, before launch).
     */
    public function store(RegisterRequest $request, CreateAccount $createAccount): JsonResponse
    {
        $user = $createAccount->handle(
            name: $request->validated('name'),
            email: $request->validated('email'),
            password: $request->validated('password'),
        );

        Auth::guard('web')->login($user, remember: true);
        $request->session()->regenerate();

        return (new MeResource($user))->response()->setStatusCode(201);
    }
}
