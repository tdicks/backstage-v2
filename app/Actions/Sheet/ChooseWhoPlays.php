<?php

namespace App\Actions\Sheet;

use App\Enums\AttendanceStatus;
use App\Enums\NoticeType;
use App\Exceptions\StaleVersion;
use App\Http\Resources\V1\SlotResource;
use App\Models\Attendance;
use App\Models\Jam;
use App\Models\Person;
use App\Models\Slot;
use App\Models\SlotAsk;
use App\Models\User;
use App\Support\Notices;
use App\Support\RunningOrder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

/**
 * "Who's playing?" on a set you run: put someone straight on (already agreed in person), write a
 * guest in, or ask a member, who answers with "I'm in" or "Not this time". Several people can be
 * asked for one part; the first to say yes gets it. Putting someone on a part that clashes with
 * one of theirs on the song moves them ("Move Jo to drums"): the clashing parts come off in the
 * same write, and `SwapBack` is its Undo.
 */
class ChooseWhoPlays
{
    /** @var Collection<int, Slot> the parts the last `putOn` moved someone off */
    public Collection $freed;

    public function __construct(private Notices $notices)
    {
        $this->freed = new Collection;
    }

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

        [$updated, $freed] = DB::transaction(function () use ($slot, $version, $person): array {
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

            return [$updated, $updated > 0 ? $slot->freeClashesFor($person) : new Collection];
        });

        $previous = $slot->person;
        $slot = $this->fresh($slot);

        if ($updated === 0) {
            throw $this->stale($slot);
        }

        $this->freed = $freed;
        $about = Notices::about($slot);
        $this->notices->takenOff($slot, $previous, $user->person);

        if ($previous === null) {
            $this->notices->partTaken($slot, $person);
        }

        $this->notices->tell(
            $person,
            $freed->isEmpty() ? NoticeType::PutOn : NoticeType::Moved,
            NoticeType::PutOn->value.':slot:'.$slot->id.':'.$person->id,
            $freed->isEmpty() ? $about : [...$about, 'from' => Slot::partsInWords($freed)],
            $user->person,
        );
        $this->notices->setChanged($user, $slot->setSong->set, Notices::whoPlays('put', $person, $slot), Notices::whoPlays('took', $person, $slot));

        return $slot;
    }

    /**
     * Writes in someone without an account. A guest already on this jam with the same name
     * (ignoring case), on the sheet or checked in, is the same guest; otherwise a new guest is made.
     * On a jam, being written in also checks them in once check-in is open, or counts them as going
     * before that, so they're offered for other parts tonight (agreed 2026-12-27).
     */
    public function writeInGuest(User $user, Slot $slot, int $version, string $name): Slot
    {
        Slot::loadForSheet($slot);
        Gate::forUser($user)->authorize('manage', $slot);
        $jam = $slot->setSong->set->jam;

        $guest = Person::query()
            ->guests()
            ->whereRaw('lower(name) = ?', [mb_strtolower($name)])
            ->when($jam !== null, fn ($query) => $query->where(fn ($onJam) => $onJam
                ->whereHas('slots.setSong.set', fn ($sets) => $sets->where('jam_id', $jam?->id))
                ->orWhereHas('attendances', fn ($attendances) => $attendances->where('jam_id', $jam?->id))))
            ->when($jam === null, fn ($query) => $query->whereRaw('1 = 0'))
            ->first() ?? Person::query()->create(['name' => $name]);

        $slot = $this->putOn($user, $slot, $version, $guest);

        if ($jam !== null) {
            $this->markGuestAtJam($jam, $guest, $user);
        }

        return $slot;
    }

    /** A written-in guest is here once check-in is open, and going before that. */
    private function markGuestAtJam(Jam $jam, Person $guest, User $user): void
    {
        $attendance = Attendance::query()->where('jam_id', $jam->id)->where('person_id', $guest->id)->first()
            ?? (new Attendance)->forceFill(['jam_id' => $jam->id, 'person_id' => $guest->id]);
        $attendance->status = AttendanceStatus::Coming;
        $attendance->written_in_by_person_id ??= $user->person?->id;

        if (RunningOrder::isCheckInOpen($jam)) {
            $attendance->checked_in_at ??= now();
        }

        $attendance->save();
    }

    /**
     * The back office: an admin puts someone on the part, or takes whoever's on it off (`null`),
     * at any time. Part rules are a note there, not a block: a clash keeps them on both. Asks for
     * the part go, and the usual notices are sent.
     */
    public function correct(User $user, Slot $slot, ?Person $person): Slot
    {
        Slot::loadForSheet($slot);
        Gate::forUser($user)->authorize('correct', $slot->setSong->set);

        if ($slot->person_id === $person?->id) {
            return $slot;
        }

        $previous = $slot->person;

        DB::transaction(function () use ($slot, $person): void {
            try {
                Slot::query()->whereKey($slot->id)->update([
                    'person_id' => $person?->id,
                    'version' => DB::raw('version + 1'),
                    'updated_at' => now(),
                ]);
            } catch (UniqueConstraintViolationException) {
                throw ValidationException::withMessages(['person_id' => "{$person?->displayName()}'s already down for {$slot->part->name} on this song."]);
            }

            SlotAsk::query()->where('slot_id', $slot->id)->delete();
            $person === null ? Slot::freed($slot->id) : Slot::dropSwapAsks($slot->id);
        });

        $slot = $this->fresh($slot);
        $this->notices->takenOff($slot, $previous, $user->person);

        if ($person !== null) {
            $this->notices->tell($person, NoticeType::PutOn, NoticeType::PutOn->value.':slot:'.$slot->id.':'.$person->id, Notices::about($slot), $user->person);
        }

        return $slot;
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
        $this->notices->setChanged($user, $slot->setSong->set, Notices::whoPlays('asked', $person, $slot), Notices::whoPlays('stopped', $person, $slot));

        return $this->fresh($slot);
    }

    /** "Stop asking Jo". Undo puts the ask back with `askAgain`. `$correcting`: an admin in the back office. */
    public function withdraw(User $user, SlotAsk $ask, bool $correcting = false): Slot
    {
        $slot = Slot::loadForSheet($ask->slot);
        Gate::forUser($user)->authorize(...($correcting ? ['correct', $slot->setSong->set] : ['manage', $slot]));

        DB::transaction(function () use ($ask, $slot): void {
            $ask->delete();
            Slot::query()->whereKey($slot->id)->increment('version');
        });
        $this->notices->setChanged($user, $slot->setSong->set, Notices::whoPlays('stopped', $ask->person, $slot), Notices::whoPlays('asked', $ask->person, $slot));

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
        $this->notices->setChanged($user, $slot->setSong->set, Notices::whoPlays('asked', $ask->person, $slot), Notices::whoPlays('stopped', $ask->person, $slot));

        return $this->fresh($slot);
    }

    /**
     * Guests and members can play; former members can't. Never the same part twice; a clash with
     * their other parts on the song is fine, because those come off when they take this one.
     */
    private function ensureCanPlay(Slot $slot, Person $person): void
    {
        if ($person->isAnonymised()) {
            throw ValidationException::withMessages(['person_id' => "That person isn't a member any more."]);
        }

        $problem = $slot->partProblemFor($person, "{$person->displayName()}'s", swapping: true);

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
