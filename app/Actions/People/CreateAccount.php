<?php

namespace App\Actions\People;

use App\Models\Person;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * Creates a login account and the person it belongs to. A guest who signs up keeps their person
 * (and so their slots and attendance); everyone else gets a new one.
 */
class CreateAccount
{
    public function handle(
        string $name,
        string $email,
        ?string $password,
        bool $isAdmin = false,
        bool $emailVerified = false,
        ?Person $guest = null,
        ?User $invitedBy = null,
    ): User {
        return DB::transaction(function () use ($name, $email, $password, $isAdmin, $emailVerified, $guest, $invitedBy): User {
            $user = new User(['name' => $name, 'email' => $email, 'password' => $password]);
            $user->is_admin = $isAdmin;
            $user->email_verified_at = $emailVerified ? now() : null;
            $user->invited_by_user_id = $invitedBy?->id;
            $user->save();

            $person = $guest ?? new Person;
            $person->name = $name;
            $person->user()->associate($user);
            $person->save();

            return $user->setRelation('person', $person);
        });
    }
}
