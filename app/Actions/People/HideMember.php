<?php

namespace App\Actions\People;

use App\Models\User;

/**
 * Back office › Members › Hide from lists: a test account is left out of every list of people
 * for everyone but admins (People, going and playing lists, name pickers, Search everything). It
 * still works as normal and shows on any sheet it's on (agreed 2026-12-28).
 */
class HideMember
{
    public function hide(User $member): User
    {
        $member->loadMissing('person')->person->forceFill(['hidden_at' => now()])->save();

        return $member;
    }

    public function show(User $member): User
    {
        $member->loadMissing('person')->person->forceFill(['hidden_at' => null])->save();

        return $member;
    }
}
