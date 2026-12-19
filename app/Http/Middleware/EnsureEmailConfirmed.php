<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Stops an account that has to confirm its email first: someone who joined on their own, or an
 * invited member two weeks on. They can still see who they are, resend the link, fix the address
 * and log out (routes outside this middleware).
 */
class EnsureEmailConfirmed
{
    public function handle(Request $request, Closure $next): Response
    {
        if ($request->user()?->isLockedOut()) {
            return response()->json([
                'message' => 'Confirm your email to carry on.',
                'reason' => 'email_unconfirmed',
            ], 403);
        }

        return $next($request);
    }
}
