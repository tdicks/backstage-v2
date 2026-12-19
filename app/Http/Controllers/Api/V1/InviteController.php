<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\V1\InviteResource;
use App\Http\Resources\V1\InviterResource;
use App\Models\User;
use App\Support\Invites;
use Illuminate\Http\Request;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

class InviteController extends Controller
{
    /**
     * Your invite for tonight: one link (and QR code) anyone can join with until 4am.
     */
    public function show(Request $request, Invites $invites): InviteResource
    {
        /** @var User $user */
        $user = $request->user();

        if (! $user->canInvite()) {
            throw new HttpException(403, $user->isConfirmed() ? "You can't invite people at the moment." : 'Confirm your email to invite people.');
        }

        return new InviteResource($invites->for($user));
    }

    /**
     * Who an invite is from, for the join form. Not found once it's run out.
     */
    public function inviter(string $token, Invites $invites): InviterResource
    {
        $inviter = $invites->inviter($token) ?? throw new NotFoundHttpException('That invite has run out.');

        return new InviterResource($inviter);
    }
}
