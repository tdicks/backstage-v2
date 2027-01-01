<?php

namespace App\Actions\Sheet;

use App\Enums\NoticeType;
use App\Exceptions\StaleVersion;
use App\Http\Resources\V1\SlotResource;
use App\Models\Slot;
use App\Models\SlotAsk;
use App\Models\User;
use App\Support\Notices;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

/**
 * Answering "Sam asked you". "I'm in" puts your name down (replacing whoever was on it, for a
 * swap), takes you off your parts on the song that clash with it (the ask said so upfront) and
 * withdraws every other ask on the part, so the first yes wins. "Not this time" just
 * withdraws your ask.
 */
class AnswerAsk
{
    public function __construct(private Notices $notices) {}

    public function accept(User $user, SlotAsk $ask): Slot
    {
        $slot = $this->load($user, $ask);

        if ($ask->trashed()) {
            throw $this->gone($user, $slot);
        }

        $problem = $slot->partProblemFor($user->person, "You're", swapping: true);

        if ($problem !== null) {
            throw ValidationException::withMessages(['ask' => $problem]);
        }

        $wasFree = $slot->person_id === null;
        $updated = DB::transaction(function () use ($ask, $slot, $user): int {
            if (! SlotAsk::query()->whereKey($ask->id)->lockForUpdate()->exists()) {
                return 0;
            }

            try {
                $updated = Slot::query()
                    ->whereKey($slot->id)
                    ->when($slot->person_id === null, fn ($query) => $query->whereNull('person_id'), fn ($query) => $query->where('person_id', $slot->person_id))
                    ->update([
                        'person_id' => $user->person->id,
                        'version' => DB::raw('version + 1'),
                        'updated_at' => now(),
                    ]);
            } catch (UniqueConstraintViolationException) {
                throw ValidationException::withMessages(['ask' => "You're already down for {$slot->part->name} on this song."]);
            }

            if ($updated > 0) {
                SlotAsk::query()->where('slot_id', $slot->id)->delete();
                Slot::dropSwapAsks($slot->id);
                $slot->freeClashesFor($user->person);
            }

            return $updated;
        });

        $slot = $this->fresh($slot);

        if ($updated === 0) {
            throw $this->gone($user, $slot);
        }

        if ($wasFree) {
            $this->notices->partTaken($slot, $user->person);
        }

        $this->notices->tell($ask->askedBy, NoticeType::AskAccepted, NoticeType::AskAccepted->value.':slot-ask:'.$ask->id, Notices::about($slot), $user->person);

        return $slot;
    }

    public function decline(User $user, SlotAsk $ask): Slot
    {
        $slot = $this->load($user, $ask);

        if (! $ask->trashed()) {
            DB::transaction(function () use ($ask, $slot): void {
                $ask->delete();
                Slot::query()->whereKey($slot->id)->increment('version');
            });
            $this->notices->tell($ask->askedBy, NoticeType::AskDeclined, NoticeType::AskDeclined->value.':slot-ask:'.$ask->id, Notices::about($slot), $user->person);
        }

        return $this->fresh($slot);
    }

    private function load(User $user, SlotAsk $ask): Slot
    {
        $slot = Slot::loadForSheet($ask->slot);
        $ask->setRelation('slot', $slot);
        Gate::forUser($user)->authorize('answer', $ask);

        return $slot;
    }

    private function fresh(Slot $slot): Slot
    {
        $slot = $slot->fresh() ?? $slot;
        $slot->unsetRelations();

        return Slot::loadForSheet($slot);
    }

    /** The ask went before you answered: someone else said yes first, or they stopped asking. */
    private function gone(User $user, Slot $slot): StaleVersion
    {
        $slot = $this->fresh($slot);
        $message = $slot->person !== null && $slot->person->id !== $user->person->id
            ? "{$slot->person->displayName()} got there first."
            : "You're not being asked for this any more.";

        return new StaleVersion(new SlotResource($slot), $message);
    }
}
