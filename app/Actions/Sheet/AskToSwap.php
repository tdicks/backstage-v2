<?php

namespace App\Actions\Sheet;

use App\Enums\NoticeType;
use App\Exceptions\StaleVersion;
use App\Http\Resources\V1\SlotResource;
use App\Models\Slot;
use App\Models\SlotAsk;
use App\Models\SwapAsk;
use App\Models\User;
use App\Support\Notices;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

/**
 * Asking for a part someone else holds, and the holder's answer. Nothing changes on the sheet until
 * the holder says "Let Sam have it", which moves the part, takes Sam off their parts on the song
 * that clash with it (the ask said so upfront) and drops every other ask for it. Every
 * step can be undone: stopping asking, keeping it, and letting someone have it (the holder takes it
 * back while it's still theirs to take).
 */
class AskToSwap
{
    public function __construct(private Notices $notices) {}

    /** "Ask Jo for bass". Asking again for the same part changes nothing. */
    public function ask(User $user, Slot $slot): Slot
    {
        Slot::loadForSheet($slot);
        Gate::forUser($user)->authorize('askToSwap', $slot);
        $person = $user->person;

        if ($slot->pendingSwapAsks()->contains('person_id', $person->id)) {
            return $slot;
        }

        $ask = DB::transaction(function () use ($slot, $person): SwapAsk {
            $ask = SwapAsk::query()->forceCreate(['slot_id' => $slot->id, 'person_id' => $person->id, 'holder_person_id' => $slot->person_id]);
            Slot::query()->whereKey($slot->id)->increment('version');

            return $ask;
        });

        $this->notices->asked($ask, $slot, $person);

        return $this->fresh($slot);
    }

    /** "Stop asking". Undo puts it back with `restore`. */
    public function withdraw(User $user, SwapAsk $ask): Slot
    {
        $slot = $this->load($user, $ask, 'withdraw');

        if (! $ask->trashed()) {
            $this->drop($ask, $slot);
        }

        return $this->fresh($slot);
    }

    /**
     * An admin cancelling an ask from the back office (agreed 2026-12-29): it goes as if the asker
     * had said "Stop asking", and nobody is told.
     */
    public function cancel(User $user, SwapAsk $ask): Slot
    {
        $slot = Slot::loadForSheet(Slot::withTrashed()->findOrFail($ask->slot_id));
        Gate::forUser($user)->authorize('correct', $slot->setSong->set);

        if (! $ask->trashed()) {
            $this->drop($ask, $slot);
        }

        return $this->fresh($slot);
    }

    /** Undo for "Stop asking" or "Keep it", while the same person still holds the part. */
    public function restore(User $user, SwapAsk $ask): Slot
    {
        $slot = $this->load($user, $ask, 'restore');

        if (! $ask->trashed()) {
            return $slot;
        }

        if ($ask->accepted_at !== null || $slot->person_id !== $ask->holder_person_id) {
            throw $this->stale($slot);
        }

        DB::transaction(function () use ($ask, $slot): void {
            $ask->restore();
            Slot::query()->whereKey($slot->id)->increment('version');
        });
        $this->notices->retract(NoticeType::SwapKept->value.':ask:'.$ask->id);

        return $this->fresh($slot);
    }

    /** "Keep it". */
    public function decline(User $user, SwapAsk $ask): Slot
    {
        $slot = $this->load($user, $ask, 'answer');

        if (! $ask->trashed()) {
            $this->drop($ask, $slot);
            $this->notices->tell($ask->person, NoticeType::SwapKept, NoticeType::SwapKept->value.':ask:'.$ask->id, Notices::about($slot), $user->person);
        }

        return $this->fresh($slot);
    }

    /**
     * "Let Sam have it": Sam's name goes down in place of the holder's, conditional on the holder
     * still being on it. Every other ask for the part goes. 409 if the part changed first.
     */
    public function accept(User $user, SwapAsk $ask): Slot
    {
        $slot = $this->load($user, $ask, 'answer');
        $asker = $ask->person;

        if ($ask->trashed() || $slot->person_id !== $ask->holder_person_id) {
            throw $this->stale($slot);
        }

        if ($asker->isAnonymised()) {
            throw ValidationException::withMessages(['ask' => "That person isn't a member any more."]);
        }

        $problem = $slot->partProblemFor($asker, "{$asker->displayName()}'s", swapping: true);

        if ($problem !== null) {
            throw ValidationException::withMessages(['ask' => $problem]);
        }

        $updated = DB::transaction(function () use ($ask, $slot, $asker): int {
            if (! SwapAsk::query()->whereKey($ask->id)->lockForUpdate()->exists()) {
                return 0;
            }

            try {
                $updated = $this->move($slot, $ask->holder_person_id, $asker->id);
            } catch (UniqueConstraintViolationException) {
                throw ValidationException::withMessages(['ask' => "{$asker->displayName()}'s already down for {$slot->part->name} on this song."]);
            }

            if ($updated > 0) {
                $slot->freeClashesFor($asker);
                $ask->forceFill(['accepted_at' => now()])->save();
                Slot::dropSwapAsks($slot->id);
                SlotAsk::query()->where('slot_id', $slot->id)->delete();
            }

            return $updated;
        });

        if ($updated === 0) {
            throw $this->stale($slot);
        }

        $about = Notices::about($slot);
        $this->notices->tell($asker, NoticeType::SwapLetHave, NoticeType::SwapLetHave->value.':ask:'.$ask->id, $about, $user->person);
        $this->notices->tellRunners(
            $slot->setSong->set,
            NoticeType::SwapOnYourSet,
            NoticeType::SwapOnYourSet->value.':ask:'.$ask->id,
            [...$about, 'from' => $slot->person?->displayName() ?? 'nobody', 'to' => $asker->displayName()],
            $user->person,
            [$ask->holder_person_id, $asker->id],
        );

        return $this->fresh($slot);
    }

    /**
     * Undo for "Let Sam have it": the holder's name goes back, and Sam's ask is open again, as long
     * as Sam is still on the part.
     */
    public function takeBack(User $user, SwapAsk $ask): Slot
    {
        $slot = $this->load($user, $ask, 'answer');

        if ($ask->accepted_at === null || $slot->person_id !== $ask->person_id) {
            throw $this->stale($slot);
        }

        $updated = DB::transaction(function () use ($ask, $slot): int {
            $updated = $this->move($slot, $ask->person_id, $ask->holder_person_id);

            if ($updated > 0) {
                $ask->forceFill(['accepted_at' => null, 'deleted_at' => null])->save();
            }

            return $updated;
        });

        if ($updated === 0) {
            throw $this->stale($slot);
        }

        $this->notices->retract(NoticeType::SwapLetHave->value.':ask:'.$ask->id);
        $this->notices->retract(NoticeType::SwapOnYourSet->value.':ask:'.$ask->id);

        return $this->fresh($slot);
    }

    private function move(Slot $slot, int $from, int $to): int
    {
        return Slot::query()->whereKey($slot->id)->where('person_id', $from)->update([
            'person_id' => $to,
            'version' => DB::raw('version + 1'),
            'updated_at' => now(),
        ]);
    }

    private function drop(SwapAsk $ask, Slot $slot): void
    {
        DB::transaction(function () use ($ask, $slot): void {
            $ask->delete();
            Slot::query()->whereKey($slot->id)->increment('version');
        });
    }

    private function load(User $user, SwapAsk $ask, string $ability): Slot
    {
        $slot = Slot::loadForSheet(Slot::withTrashed()->findOrFail($ask->slot_id));
        $ask->setRelation('slot', $slot);
        $ask->loadMissing('person');
        Gate::forUser($user)->authorize($ability, $ask);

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
        return new StaleVersion(new SlotResource($this->fresh($slot)), 'This part changed. Have another look.');
    }
}
