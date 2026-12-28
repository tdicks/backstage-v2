<?php

namespace App\Actions\People;

use App\Models\User;
use Illuminate\Validation\ValidationException;

/**
 * Back office › Members: who is an admin and who can invite people. Backstage always keeps at
 * least one admin, and an admin can't take their own admin rights away.
 */
class MemberPermissions
{
    public function setAdmin(User $admin, User $member, bool $isAdmin): User
    {
        if (! $isAdmin && $member->is($admin)) {
            throw ValidationException::withMessages(['is_admin' => 'Another admin has to take your admin rights away.']);
        }

        if (! $isAdmin && $member->is_admin && User::query()->where('is_admin', true)->whereNull('removed_at')->count() <= 1) {
            throw ValidationException::withMessages(['is_admin' => "{$member->name} is the only admin. Make someone else an admin first."]);
        }

        $member->forceFill(['is_admin' => $isAdmin])->save();

        return $member;
    }

    public function setInviting(User $member, bool $canInvite): User
    {
        $member->forceFill(['can_invite' => $canInvite])->save();

        return $member;
    }
}
