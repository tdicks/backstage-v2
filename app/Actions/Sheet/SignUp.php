<?php

namespace App\Actions\Sheet;

use App\Exceptions\StaleVersion;
use App\Http\Resources\V1\SlotResource;
use App\Models\Slot;
use App\Models\SlotInterest;
use App\Models\User;
use App\Support\Notices;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

/**
 * Puts the person's own name in a free slot. The write is a conditional update on the slot still
 * being free at the version the person saw, so two people tapping at once can't both win: the
 * second gets a 409 naming who got there first. "Swap to drums" (`$swap`) also takes them off
 * their parts on the song that clash with it, in the same write; `SwapBack` is its Undo.
 */
class SignUp
{
    /** @var Collection<int, Slot> the parts the last swap took you off */
    public Collection $freed;

    public function __construct(private Notices $notices)
    {
        $this->freed = new Collection;
    }

    public function handle(User $user, Slot $slot, int $version, bool $swap = false): Slot
    {
        Slot::loadForSheet($slot);
        $person = $user->person;

        if (! $slot->isFree() || ! $slot->isVersion($version)) {
            throw $this->stale($slot);
        }

        Gate::forUser($user)->authorize('signUp', [$slot, $swap]);

        [$updated, $freed] = DB::transaction(function () use ($slot, $version, $person, $swap): array {
            try {
                $updated = Slot::query()
                    ->whereKey($slot->id)
                    ->whereNull('person_id')
                    ->where('version', $version)
                    ->update([
                        'person_id' => $person->id,
                        'version' => DB::raw('version + 1'),
                        'updated_at' => now(),
                    ]);
            } catch (UniqueConstraintViolationException) {
                $updated = 0;
            }

            return [$updated, $updated > 0 && $swap ? $slot->freeClashesFor($person) : new Collection];
        });

        $slot = $this->fresh($slot);

        if ($updated === 0) {
            throw $this->stale($slot);
        }

        // Taking the part settles your interest in it.
        SlotInterest::query()->where('slot_id', $slot->id)->where('person_id', $person->id)->delete();
        $this->freed = $freed;
        $this->notices->signedUp($slot, $person, $freed);

        return $slot;
    }

    private function fresh(Slot $slot): Slot
    {
        $slot = $slot->fresh() ?? $slot;
        $slot->unsetRelations();

        return Slot::loadForSheet($slot);
    }

    private function stale(Slot $slot): StaleVersion
    {
        $message = $slot->person === null
            ? 'This slot changed. Have another look.'
            : "{$slot->person->displayName()} got there first.";

        return new StaleVersion(new SlotResource($slot), $message);
    }
}
