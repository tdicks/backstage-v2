<?php

namespace App\Actions\People;

use App\Models\Notice;
use App\Models\Person;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * "Remove from Backstage" (back office). Anonymises rather than deletes, so every row that points
 * at the member keeps working: their name becomes "Former member" on every sheet, their contact
 * details, password, devices and notices go, and the account is locked out for good.
 */
class RemoveMember
{
    public function handle(User $user): void
    {
        DB::transaction(function () use ($user): void {
            DB::table('password_reset_tokens')->where('email', $user->email)->delete();

            $user->forceFill([
                'name' => Person::FORMER_MEMBER_NAME,
                'email' => "removed-{$user->id}@backstage.invalid",
                'pending_email' => null,
                'password' => null,
                'remember_token' => null,
                'notification_settings' => null,
                'is_admin' => false,
                'can_invite' => false,
                'removed_at' => now(),
            ])->save();

            $person = $user->person;
            $person->forceFill(['name' => Person::FORMER_MEMBER_NAME, 'anonymised_at' => now()])->save();
            $person->parts()->detach();

            Notice::query()->where('person_id', $person->id)->delete();
            $user->pushSubscriptions()->delete();
            DB::table('sessions')->where('user_id', $user->id)->delete();
        });
    }
}
