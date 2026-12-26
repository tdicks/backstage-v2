<?php

namespace App\Actions\People;

use App\Enums\JamStatus;
use App\Models\Notice;
use App\Models\Person;
use App\Models\Slot;
use App\Models\SlotAsk;
use App\Models\SwapAsk;
use App\Models\User;
use App\Support\Notices;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;

/**
 * "Remove from Backstage" (back office). Anonymises rather than deletes, so every row that points
 * at the member keeps working: their name becomes "Former member" on every sheet, their contact
 * details, password, devices, notices, bio and photo go, and the account is locked out for good. Parts they
 * held on sets still to be played are freed, and whoever runs those sets is told.
 */
class RemoveMember
{
    public function __construct(private Notices $notices, private PeoplePhotos $photos) {}

    public function handle(User $user): void
    {
        $name = $user->person->displayName();

        $freed = DB::transaction(function () use ($user): Collection {
            $freed = $this->freeUpcomingParts($user->person);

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
            $person->forceFill(['name' => Person::FORMER_MEMBER_NAME, 'bio' => null, 'anonymised_at' => now()])->save();
            $this->photos->forget($person);
            $person->parts()->detach();

            Notice::query()->where('person_id', $person->id)->delete();
            $user->pushSubscriptions()->delete();
            DB::table('sessions')->where('user_id', $user->id)->delete();

            return $freed;
        });

        $this->notices->memberLeft($freed, $name, $user->person->id);
    }

    /**
     * Takes them off every part on a set that hasn't been played yet, and drops their open asks.
     *
     * @return Collection<int, Slot>
     */
    private function freeUpcomingParts(Person $person): Collection
    {
        $slots = Slot::query()
            ->where('person_id', $person->id)
            ->whereHas('setSong.set', fn (Builder $set) => $set
                ->whereNull('played_at')
                ->where(fn (Builder $set) => $set
                    ->whereNull('jam_id')
                    ->orWhereHas('jam', fn (Builder $jam) => $jam->where('status', '!=', JamStatus::Finished))))
            ->get();

        foreach ($slots as $slot) {
            Slot::query()->whereKey($slot->id)->update([
                'person_id' => null,
                'version' => DB::raw('version + 1'),
                'updated_at' => now(),
            ]);
            Slot::dropSwapAsks($slot->id);
        }

        SwapAsk::query()->where('person_id', $person->id)->delete();
        SlotAsk::query()->where('person_id', $person->id)->delete();

        return $slots;
    }
}
