<?php

namespace App\Actions\Sheet;

use App\Enums\NoticeType;
use App\Exceptions\StaleVersion;
use App\Http\Resources\V1\SlotResource;
use App\Models\Person;
use App\Models\Slot;
use App\Models\SlotAsk;
use App\Models\User;
use App\Support\Notices;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

/**
 * "Who's playing?" on a set you run: put someone straight on (already agreed in person), write a
 * guest in, or ask a member, who answers with "I'm in" or "Not this time". Several people can be
 * asked for one part; the first to say yes gets it.
 */
class ChooseWhoPlays
{
    public function __construct(private Notices $notices) {}

    /**
     * Puts someone's name down straight away, replacing whoever was on it, and withdraws any asks.
     * Sent with the slot's version the person saw.
     */
    public function putOn(User $user, Slot $slot, int $version, Person $person): Slot
    {
        Slot::loadForSheet($slot);
        Gate::forUser($user)->authorize('manage', $slot);

        if (! $slot->isVersion($version)) {
            throw $this->stale($slot);
        }

        if ($slot->person_id === $person->id) {
            return $slot;
        }

        $this->ensureCanPlay($slot, $person);

        $updated = DB::transaction(function () use ($slot, $version, $person): int {
            try {
                $updated = Slot::query()->whereKey($slot->id)->where('version', $version)->update([
                    'person_id' => $person->id,
                    'version' => DB::raw('version + 1'),
                    'updated_at' => now(),
                ]);
            } catch (UniqueConstraintViolationException) {
                throw ValidationException::withMessages(['person_id' => "{$person->displayName()}'s already down for {$slot->part->name} on this song."]);
            }

            if ($updated > 0) {
                SlotAsk::query()->where('slot_id', $slot->id)->delete();
                Slot::dropSwapAsks($slot->id);
            }

            return $updated;
        });

        $previous = $slot->person;
        $slot = $this->fresh($slot);

        if ($updated === 0) {
            throw $this->stale($slot);
        }

        $this->notices->takenOff($slot, $previous, $user->person);
        $this->notices->tell($person, NoticeType::PutOn, NoticeType::PutOn->value.':slot:'.$slot->id.':'.$person->id, Notices::about($slot), $user->person);

        return $slot;
    }

    /**
     * Writes in someone without an account. A guest already written in on this jam with the same
     * name (ignoring case) is the same guest; otherwise a new guest is made.
     */
    public function writeInGuest(User $user, Slot $slot, int $version, string $name): Slot
    {
        Slot::loadForSheet($slot);
        Gate::forUser($user)->authorize('manage', $slot);
        $jamId = $slot->setSong->set->jam_id;

        $guest = Person::query()
            ->whereNull('user_id')
            ->whereNull('anonymised_at')
            ->whereRaw('lower(name) = ?', [mb_strtolower($name)])
            ->whereHas('slots.setSong.set', fn ($query) => $query->where('jam_id', $jamId))
            ->first() ?? Person::query()->create(['name' => $name]);

        return $this->putOn($user, $slot, $version, $guest);
    }

    /** Asks a member to play the part. Asking someone already asked changes nothing. */
    public function ask(User $user, Slot $slot, Person $person): Slot
    {
        Slot::loadForSheet($slot);
        Gate::forUser($user)->authorize('manage', $slot);
        Gate::forUser($user)->authorize('askToPlay', $slot->setSong->set);

        if ($person->isGuest() || $person->isAnonymised()) {
            throw ValidationException::withMessages(['person_id' => 'Only people with an account can be asked. Write them in as a guest instead.']);
        }

        if ($slot->person_id === $person->id) {
            throw ValidationException::withMessages(['person_id' => "{$person->displayName()}'s already on {$slot->part->name}."]);
        }

        $this->ensureCanPlay($slot, $person);

        if ($slot->asks->contains('person_id', $person->id)) {
            return $slot;
        }

        $ask = DB::transaction(function () use ($user, $slot, $person): SlotAsk {
            $ask = SlotAsk::onlyTrashed()->where('slot_id', $slot->id)->where('person_id', $person->id)->latest('id')->first();

            if ($ask !== null) {
                $ask->restore();
                $ask->forceFill(['asked_by_person_id' => $user->person->id])->save();
            } else {
                $ask = SlotAsk::query()->forceCreate(['slot_id' => $slot->id, 'person_id' => $person->id, 'asked_by_person_id' => $user->person->id]);
            }

            Slot::query()->whereKey($slot->id)->increment('version');

            return $ask;
        });

        $this->notices->asked($ask, $slot, $user->person);

        return $this->fresh($slot);
    }

    /** "Stop asking Jo". Undo puts the ask back with `askAgain`. */
    public function withdraw(User $user, SlotAsk $ask): Slot
    {
        $slot = Slot::loadForSheet($ask->slot);
        Gate::forUser($user)->authorize('manage', $slot);

        DB::transaction(function () use ($ask, $slot): void {
            $ask->delete();
            Slot::query()->whereKey($slot->id)->increment('version');
        });

        return $this->fresh($slot);
    }

    /** Puts a withdrawn ask back (Undo), unless someone has the part by now. */
    public function askAgain(User $user, SlotAsk $ask): Slot
    {
        $slot = Slot::loadForSheet($ask->slot);
        Gate::forUser($user)->authorize('manage', $slot);

        if (! $ask->trashed()) {
            return $slot;
        }

        if ($slot->person_id !== null && $slot->updated_at > $ask->deleted_at) {
            throw ValidationException::withMessages(['ask' => "{$slot->person->displayName()}'s on {$slot->part->name} now."]);
        }

        DB::transaction(function () use ($ask, $slot): void {
            $ask->restore();
            Slot::query()->whereKey($slot->id)->increment('version');
        });
        $this->notices->retract(NoticeType::AskDeclined->value.':slot-ask:'.$ask->id);

        return $this->fresh($slot);
    }

    /**
     * Guests and members can play; former members can't. Part rules apply (not the same part
     * twice, no clashing parts on one song).
     */
    private function ensureCanPlay(Slot $slot, Person $person): void
    {
        if ($person->isAnonymised()) {
            throw ValidationException::withMessages(['person_id' => "That person isn't a member any more."]);
        }

        $problem = $slot->partProblemFor($person, "{$person->displayName()}'s");

        if ($problem !== null) {
            throw ValidationException::withMessages(['person_id' => $problem]);
        }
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
