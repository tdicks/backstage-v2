<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Notifications\Account\EmailChanged;
use App\Support\Sessions;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Notification;

/**
 * The links in account emails. Each checks its signature, does its one thing, logs in on that
 * device and hands over to the app with a word for the toast.
 */
class EmailLinkController extends Controller
{
    /**
     * "Finish joining" or "Confirm my email".
     */
    public function confirm(Request $request, User $user, string $hash): RedirectResponse
    {
        if (! $request->hasValidSignature() || ! hash_equals(sha1($user->getEmailForVerification()), $hash)) {
            return redirect('/confirm-email?link=expired');
        }

        $user->markEmailAsVerified();
        Auth::guard('web')->login($user, remember: true);
        $request->session()->regenerate();

        return redirect('/?confirmed=1');
    }

    /**
     * "Use this email": the new address takes over, the old one is told, other devices log out.
     */
    public function change(Request $request, User $user, string $hash, Sessions $sessions): RedirectResponse
    {
        $newEmail = $user->pending_email;

        if (! $request->hasValidSignature() || $newEmail === null || ! hash_equals(sha1($newEmail), $hash)) {
            return redirect('/you/details?link=expired');
        }

        if (User::query()->whereKeyNot($user->id)->whereRaw('lower(email) = ?', [mb_strtolower($newEmail)])->exists()) {
            $user->forceFill(['pending_email' => null])->save();

            return redirect('/you/details?link=taken');
        }

        $oldEmail = $user->email;
        $user->forceFill(['email' => $newEmail, 'pending_email' => null, 'email_verified_at' => now()]);
        $sessions->keepOnly($request, $user);
        Notification::route('mail', $oldEmail)->notify(new EmailChanged($user->name, $newEmail));

        return redirect('/you/details?email=changed');
    }
}
