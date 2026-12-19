<?php

namespace App\Support;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Logs an account out everywhere but here: after a new password or a changed email. Ends the other
 * stored sessions and the "remember me" cookies, then logs this device back in with a fresh one.
 */
class Sessions
{
    public function keepOnly(Request $request, User $user): void
    {
        $user->setRememberToken(Str::random(60));
        $user->save();

        DB::table('sessions')
            ->where('user_id', $user->id)
            ->when($request->hasSession(), fn ($query) => $query->where('id', '!=', $request->session()->getId()))
            ->delete();

        Auth::guard('web')->login($user, remember: true);

        if ($request->hasSession()) {
            $request->session()->regenerate();
        }
    }
}
