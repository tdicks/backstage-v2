<?php

namespace App\Actions\People;

use App\Models\Person;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * A member's own details, changed by them on You or by an admin in the back office: their name,
 * what they say about themselves, whether they show in People, and the parts they play.
 */
class UpdateMember
{
    /** The name shows on the account and on every sheet. */
    public function rename(User $member, string $name): User
    {
        DB::transaction(function () use ($member, $name): void {
            $member->forceFill(['name' => $name])->save();
            $member->loadMissing('person')->person->forceFill(['name' => $name])->save();
        });

        return $member;
    }

    /**
     * @param  array{bio?: string|null, show_in_people?: bool}  $changes
     */
    public function about(Person $person, array $changes): Person
    {
        if (array_key_exists('bio', $changes)) {
            $bio = trim((string) $changes['bio']);
            $person->bio = $bio === '' ? null : $bio;
        }

        if (array_key_exists('show_in_people', $changes)) {
            $person->show_in_people = (bool) $changes['show_in_people'];
        }

        $person->save();

        return $person;
    }

    /**
     * @param  list<int>  $partIds
     */
    public function parts(Person $person, array $partIds): Person
    {
        $person->parts()->sync($partIds);

        return $person;
    }

    /**
     * An admin fixes a member's email (a typo, or a new address they've told the host). The new
     * address needs confirming, so a confirm link goes to it.
     */
    public function correctEmail(User $member, string $email): User
    {
        $email = mb_strtolower(trim($email));

        if ($email === mb_strtolower($member->email)) {
            return $member;
        }

        if (User::query()->whereKeyNot($member->id)->whereRaw('lower(email) = ?', [$email])->exists()) {
            throw ValidationException::withMessages(['email' => "There's already an account for {$email}."]);
        }

        $member->forceFill(['email' => $email, 'pending_email' => null, 'email_verified_at' => null])->save();
        $member->sendEmailVerificationNotification();

        return $member;
    }
}
