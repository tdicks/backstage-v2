<?php

namespace App\Actions\People;

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Password;
use Illuminate\Validation\ValidationException;

/**
 * Back office › Members › Bring back: a removed member returns under the name and email the
 * admin enters, and their past sets and jams are theirs again. What removing them wiped (their
 * old details, bio, photo, parts they play) and the parts they were freed from stay gone. A link
 * to choose a password goes to the email.
 */
class BringBackMember
{
    public function handle(User $member, string $name, string $email): User
    {
        $email = mb_strtolower(trim($email));

        if (User::query()->whereKeyNot($member->id)->whereRaw('lower(email) = ?', [$email])->exists()) {
            throw ValidationException::withMessages(['email' => "There's already an account for {$email}."]);
        }

        DB::transaction(function () use ($member, $name, $email): void {
            $member->forceFill([
                'name' => $name,
                'email' => $email,
                'email_verified_at' => now(),
                'removed_at' => null,
                'can_invite' => true,
            ])->save();
            $member->loadMissing('person')->person->forceFill(['name' => $name, 'anonymised_at' => null])->save();
        });

        Password::broker()->sendResetLink(['email' => $email]);

        return $member;
    }
}
