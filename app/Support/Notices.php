<?php

namespace App\Support;

use App\Enums\AttendanceStatus;
use App\Enums\JamStatus;
use App\Enums\NoticeGroup;
use App\Enums\NoticeType;
use App\Models\Jam;
use App\Models\Notice;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\SlotAsk;
use App\Models\SlotInterest;
use App\Models\Song;
use App\Models\SwapAsk;
use App\Models\User;
use App\Notifications\PhoneNotice;
use App\Policies\SetPolicy;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection as EloquentCollection;
use Illuminate\Support\Collection;

/**
 * The one way notices are sent, always from the action that caused them. Nobody is told about
 * something they did themselves, guests and former members are never told, an Undo takes the
 * notice back if it hasn't been seen, accounts still waiting on their email aren't told, and quick runs of sign-ups on a set become one notice.
 * Nothing is sent about a finished jam.
 * Anyone who turned phone notifications on for a notice's group also gets it on their phone.
 */
class Notices
{
    /** Sign-ups on a set, or new sets at a jam, within this many minutes of the first join the same notice. */
    private const int GROUP_MINUTES = 30;

    /** Members who haven't been to a jam (or joined) in this many months aren't told about new jams. */
    public const int ACTIVE_MONTHS = 6;

    /**
     * @param  array<string, mixed>  $data
     */
    public function tell(?Person $to, NoticeType $type, string $key, array $data, ?Person $actor = null): void
    {
        if (! $this->canTell($to, $actor) || $this->isFinishedJam($data['jam_id'] ?? null)) {
            return;
        }

        $notice = Notice::query()->create([
            'person_id' => $to->id,
            'type' => $type,
            'key' => $key,
            'data' => ['actor' => $actor?->displayName(), 'actor_id' => $actor?->id, ...$data],
        ]);

        $this->toPhone($to, $type->group(), PhoneNotice::forNotice($notice, $this->where($data), $notice->url()));
    }

    /**
     * "Sam asked for your bass" or "Priya asked you to play keys" on the asked person's phone, a
     * minute later and only if the ask still stands. Home shows these without a notice.
     */
    public function asked(SwapAsk|SlotAsk $ask, Slot $slot, Person $asker): void
    {
        $to = $ask instanceof SwapAsk ? $slot->person : $ask->person;

        if (! $this->canTell($to, $asker)) {
            return;
        }

        $about = self::about($slot);
        $part = mb_strtolower($about['part']);
        $title = $ask instanceof SwapAsk ? "{$asker->displayName()} asked for your {$part}" : "{$asker->displayName()} asked you to play {$part}";
        $body = $about['song'].', in '.$about['set'].($about['jam'] === null ? '' : ' at '.$about['jam']);

        $this->toPhone(
            $to,
            NoticeGroup::Asks,
            (new PhoneNotice($title, $body, '/', 'ask:'.$ask::class.':'.$ask->id, [$ask::class, $ask->id]))->delay(now()->addMinute()),
        );
    }

    /**
     * A part came free: everyone interested in it hears on their phone at once, past the Undo and
     * only if it's still free and they're still interested (agreed 2026-12-21, no head start:
     * user decision 2026-12-31). Home's Requests shows it without a notice.
     */
    public function cameFree(int $slotId): void
    {
        $slot = Slot::query()->with(['interests.person.user', 'part', 'setSong.song', 'setSong.set.jam'])->find($slotId);

        if ($slot === null || ! $slot->isFree() || $slot->interests->isEmpty() || ! self::isTakingNames($slot)) {
            return;
        }

        $about = self::about($slot);
        $where = implode(' · ', array_filter([$about['set'], $about['jam']]));

        foreach ($slot->interests as $interest) {
            if (! $this->canTell($interest->person, null)) {
                continue;
            }

            $this->toPhone(
                $interest->person,
                NoticeGroup::Asks,
                (new PhoneNotice(
                    "{$about['part']} on {$about['song']} is free",
                    'You said you might play it'.($where === '' ? '' : " · {$where}"),
                    '/sets/'.$slot->setSong->set_id,
                    'free:'.$slot->id.':'.$interest->person_id,
                    freeFor: [$slot->id, $interest->person_id],
                ))->delay(now()->addSeconds(PhoneNotice::UNDO_DELAY_SECONDS)),
            );
        }
    }

    /**
     * A set went on stage (user decision 2027-01-01, mock-up https://claude.ai/artifact/VhHqXHhfLoe8m3mDtpr7gZ):
     * the one time members hear where the night has got to, since the order can change until the host
     * starts a set. Everyone on a part hears "Sam's set is on stage · You're on vocals for Seven Nation
     * Army"; whoever runs it and its collaborators hear "Your set is on stage". To their phone only,
     * in Your parts, past the Undo and only if the set is still on (`PhoneNotice::$onStage`).
     */
    public function onStage(Set $set, Person $actor): void
    {
        $set->loadMissing(['jam', 'owner', 'collaborators', 'freeJamPlayers.person.user', 'setSongs.song', 'setSongs.slots.part', 'setSongs.slots.person.user']);
        $jam = $set->jam;

        if ($jam === null) {
            return;
        }

        // A free jam tells the people from the app on it, not the host who added it (user decision 2027-01-02).
        if ($set->isFreeJam()) {
            $set->freeJamPlayers->pluck('person')->filter()->unique('id')
                ->each(function (Person $person) use ($set, $jam, $actor): void {
                    if ($this->canTell($person, $actor)) {
                        $this->toPhone($person, NoticeGroup::Parts, (new PhoneNotice(
                            "You’re on stage: {$set->name}",
                            "{$jam->name} · free jam",
                            '/jams/'.$jam->id,
                            'on-stage:'.$set->id.':'.$person->id,
                            onStage: [$jam->id, $set->id],
                        ))->delay(now()->addSeconds(PhoneNotice::UNDO_DELAY_SECONDS)));
                    }
                });

            return;
        }

        $songs = $set->setSongs->sortBy('position')->filter(fn (SetSong $setSong): bool => $setSong->isAvailable())->values();
        $runners = $this->runners($set);
        $url = '/jams/'.$jam->id;
        $delay = now()->addSeconds(PhoneNotice::UNDO_DELAY_SECONDS);
        $count = $songs->count();

        foreach ($runners as $runner) {
            if ($this->canTell($runner, $actor)) {
                $this->toPhone($runner, NoticeGroup::Parts, (new PhoneNotice(
                    'Your set is on stage',
                    "{$set->name} · {$count} ".($count === 1 ? 'song' : 'songs')." · {$jam->name}",
                    $url,
                    'on-stage:'.$set->id.':'.$runner->id,
                    onStage: [$jam->id, $set->id],
                ))->delay($delay));
            }
        }

        $songs->flatMap(fn (SetSong $setSong) => $setSong->slots->filter(fn (Slot $slot): bool => $slot->person !== null))
            ->groupBy('person_id')
            ->reject(fn (Collection $slots, int $personId): bool => $runners->contains('id', $personId))
            ->each(function (Collection $slots) use ($set, $jam, $actor, $url, $delay): void {
                $person = $slots->first()->person;

                if (! $this->canTell($person, $actor)) {
                    return;
                }

                $first = $slots->first()->setSong;
                $parts = $slots->filter(fn (Slot $slot): bool => $slot->set_song_id === $first->id)->map(fn (Slot $slot): string => mb_strtolower($slot->part->name))->unique()->values()->all();
                $more = $slots->pluck('set_song_id')->unique()->count() - 1;

                $this->toPhone($person, NoticeGroup::Parts, (new PhoneNotice(
                    "{$set->name} is on stage",
                    'You’re on '.collect($parts)->join(', ', ' and ')." for {$first->song->title}".($more > 0 ? ", then {$more} more ".($more === 1 ? 'song' : 'songs') : '')." · {$jam->name}",
                    $url,
                    'on-stage:'.$set->id.':'.$person->id,
                    onStage: [$jam->id, $set->id],
                ))->delay($delay));
            });
    }

    /**
     * The 12:17 reminder (`NudgeInterested`): "Keys on Valerie is still free", to their phone only;
     * Home's Requests already shows it. Skipped if it's taken or they stop being interested first.
     */
    public function stillFree(SlotInterest $interest): void
    {
        $slot = $interest->slot;

        if (! $this->canTell($interest->person, null)) {
            return;
        }

        $about = self::about($slot);
        $where = implode(' · ', array_filter([$about['set'], $about['jam']]));

        $this->toPhone(
            $interest->person,
            NoticeGroup::Asks,
            new PhoneNotice(
                "{$about['part']} on {$about['song']} is still free",
                'You said you might play it'.($where === '' ? '' : " · {$where}"),
                '/sets/'.$slot->setSong->set_id,
                'still-free:'.$slot->id.':'.$interest->person_id,
                freeFor: [$slot->id, $interest->person_id],
            ),
        );
    }

    /**
     * Someone took a free part (signed up, put on, said yes, written in): their own interest in it
     * is settled, and anyone else interested is told "Sam took drums on Valerie", so nobody reaches
     * for it. The others' interest stays, in case it comes free again.
     */
    public function partTaken(Slot $slot, Person $taker): void
    {
        SlotInterest::query()->where('slot_id', $slot->id)->where('person_id', $taker->id)->delete();
        $slot->loadMissing('interests.person');

        foreach ($slot->interests->where('person_id', '!=', $taker->id) as $interest) {
            $key = NoticeType::InterestTaken->value.':slot:'.$slot->id.':'.$interest->person_id;
            $this->retract($key);
            $this->tell($interest->person, NoticeType::InterestTaken, $key, self::about($slot), $taker);
        }
    }

    /** The song could still take a name: not played or skipped, on a jam taking names and a set not played, or planned. */
    private static function isTakingNames(Slot $slot): bool
    {
        $set = $slot->setSong->set;

        if ($slot->setSong->played_at !== null || $slot->setSong->skipped_at !== null) {
            return false;
        }

        if ($set->jam === null) {
            return true;
        }

        return $set->jam->status !== JamStatus::Finished && ! $set->isPlayed() && $set->jam->is_taking_names && $set->is_taking_names;
    }

    /**
     * Tells whoever runs the set: its owner and helpers.
     *
     * @param  array<string, mixed>  $data
     * @param  list<int>  $except  people who already know, e.g. both sides of a swap
     */
    public function tellRunners(Set $set, NoticeType $type, string $key, array $data, ?Person $actor = null, array $except = []): void
    {
        foreach ($this->runners($set) as $runner) {
            if (! in_array($runner->id, $except, true)) {
                $this->tell($runner, $type, $key, $data, $actor);
            }
        }
    }

    /**
     * "Jo signed up for drums on Valerie", grouped per set while unseen and recent. A swap says what
     * it freed: "Jo swapped to drums on Valerie, so lead guitar is free".
     *
     * @param  iterable<int, Slot>  $freed
     */
    public function signedUp(Slot $slot, Person $who, iterable $freed = []): void
    {
        $about = self::about($slot);
        $set = $slot->setSong->set;
        $key = NoticeType::SignedUp->value.':set:'.$set->id;
        $signUp = ['name' => $who->displayName(), 'person_id' => $who->id, 'part' => $about['part'], 'song' => $about['song']];
        $freedParts = Slot::partsInWords($freed);

        if ($freedParts !== '') {
            $signUp['freed'] = $freedParts;
        }

        foreach ($this->runners($set) as $runner) {
            if (! $this->canTell($runner, $who)) {
                continue;
            }

            $recent = Notice::query()
                ->where('person_id', $runner->id)
                ->where('key', $key)
                ->unread()
                ->where('created_at', '>=', now()->subMinutes(self::GROUP_MINUTES))
                ->latest('id')
                ->first();

            if ($recent !== null) {
                $recent->data = [...$recent->data, 'sign_ups' => [...($recent->data['sign_ups'] ?? []), $signUp]];
                $recent->save();

                continue;
            }

            $notice = Notice::query()->create([
                'person_id' => $runner->id,
                'type' => NoticeType::SignedUp,
                'key' => $key,
                'data' => [...$about, 'sign_ups' => [$signUp]],
            ]);

            $this->toPhone($runner, NoticeGroup::Sets, PhoneNotice::forNotice($notice, $this->where($about), $notice->url()));
        }
    }

    /**
     * "New set at Friday jam: Pop set, with Valerie", sent when a set's first song goes on and
     * grouped per jam while unseen and recent, so songs and other sets added soon after join it.
     * Goes to active members except anyone not going to that jam and whoever runs the set.
     */
    public function setsAdded(Set $set, Song $song, bool $isFirstSong, Person $actor): void
    {
        $set->loadMissing('jam');
        $jam = $set->jam;

        if ($jam === null || $jam->status === JamStatus::Finished || ($jam->starts_on->isPast() && ! $jam->starts_on->isToday())) {
            return;
        }

        $key = NoticeType::SetsAdded->value.':jam:'.$jam->id;
        $notGoing = $jam->attendances()->where('status', AttendanceStatus::NotComing)->pluck('person_id')->all();
        $runners = $this->runners($set)->pluck('id')->all();
        $people = $this->activeMembers()
            ->reject(fn (Person $person): bool => in_array($person->id, [...$notGoing, ...$runners], true) || ! $this->canTell($person, $actor));

        $recent = Notice::query()
            ->whereIn('person_id', $people->pluck('id'))
            ->where('key', $key)
            ->unread()
            ->where('created_at', '>=', now()->subMinutes(self::GROUP_MINUTES))
            ->latest('id')
            ->get()
            ->unique('person_id')
            ->keyBy('person_id');

        foreach ($people as $person) {
            $notice = $recent->get($person->id);

            if ($notice === null && ! $isFirstSong) {
                continue;
            }

            if ($notice === null) {
                $data = ['actor_id' => $actor->id, 'jam' => $jam->name, 'jam_id' => $jam->id, 'sets' => [['id' => $set->id, 'name' => $set->name, 'songs' => [$song->title]]]];
                $notice = Notice::query()->create(['person_id' => $person->id, 'type' => NoticeType::SetsAdded, 'key' => $key, 'data' => $data]);
                $this->toPhone($person, NoticeGroup::Jams, PhoneNotice::forNotice($notice, $jam->name, $notice->url()));

                continue;
            }

            $sets = collect($notice->data['sets'] ?? []);
            $index = $sets->search(fn (array $listed): bool => $listed['id'] === $set->id);

            if ($index === false) {
                $sets->push(['id' => $set->id, 'name' => $set->name, 'songs' => [$song->title]]);
            } else {
                $sets = $sets->replace([$index => [...$sets[$index], 'songs' => [...$sets[$index]['songs'], $song->title]]]);
            }

            $notice->data = [...$notice->data, 'actor_id' => $actor->id, 'sets' => $sets->values()->all()];
            $notice->save();
        }
    }

    /**
     * "Sofie's set Alter Bridge is looking for drums: Blackbird and Rise Today" (agreed 2026-12-26,
     * mock-up https://claude.ai/artifact/3o43wg2BSa7UwG8HRHc8oU), to active members who play one of
     * its open parts and aren't on it, naming only the parts they play. Once per set per person: a
     * notice already sent, seen or not, means nothing new. Undo (`stoppedLooking` straight after)
     * takes it back before it reaches a phone.
     */
    public function lookingForPerformers(Set $set, Person $actor): void
    {
        if ($set->jam_id !== null || ! $set->is_looking_for_performers) {
            return;
        }

        // A copy, so the set the caller sends back keeps the relations it loaded.
        $set = Set::query()->whereKey($set->id)->with(['owner', 'collaborators', 'setSongs' => fn ($query) => $query->orderBy('position'), 'setSongs.song', 'setSongs.slots.part', 'setSongs.slots.asks'])->sole();
        $key = NoticeType::LookingForPerformers->value.':set:'.$set->id;
        $slots = $set->setSongs->flatMap(fn ($setSong) => $setSong->slots);
        $open = $slots->filter(fn (Slot $slot): bool => $slot->isFree() && $slot->asks->isEmpty());
        $onIt = [
            ...$this->runners($set)->pluck('id')->all(),
            ...$slots->pluck('person_id')->filter()->all(),
            ...$slots->flatMap(fn (Slot $slot) => $slot->asks->pluck('person_id'))->all(),
        ];
        $alreadyTold = Notice::query()->where('key', $key)->pluck('person_id')->all();

        $people = $this->activeMembers()
            ->reject(fn (Person $person): bool => in_array($person->id, [...$onIt, ...$alreadyTold], true) || ! $this->canTell($person, $actor));
        $people->load('parts');

        foreach ($people as $person) {
            $theirs = $open->filter(fn (Slot $slot): bool => $person->parts->contains('id', $slot->part_id));

            if ($theirs->isEmpty()) {
                continue;
            }

            $setName = $set->name;
            $owner = $set->owner?->displayName() ?? 'Someone';
            $data = [
                'actor' => $actor->displayName(),
                'actor_id' => $actor->id,
                'owner' => $owner,
                'set' => $setName,
                'set_id' => $set->id,
                'parts' => $theirs->map(fn (Slot $slot): string => mb_strtolower($slot->part->name))->unique()->values()->all(),
                'songs' => $set->setSongs->filter(fn ($setSong): bool => $theirs->contains('set_song_id', $setSong->id))->map(fn ($setSong): string => $setSong->song->title)->values()->all(),
            ];
            $notice = Notice::query()->create(['person_id' => $person->id, 'type' => NoticeType::LookingForPerformers, 'key' => $key, 'data' => $data]);
            $body = "{$owner}'s set · ".implode(', ', array_slice($data['songs'], 0, 2)).(count($data['songs']) > 2 ? ' and '.(count($data['songs']) - 2).' more' : '');
            $this->toPhone($person, NoticeGroup::Sets, PhoneNotice::forNotice($notice, $body, $notice->url()));
        }
    }

    /** Stopping straight after starting (Undo, or a slip) takes back notices nobody has had yet. */
    public function stoppedLooking(Set $set): void
    {
        Notice::query()
            ->where('key', NoticeType::LookingForPerformers->value.':set:'.$set->id)
            ->unread()
            ->where('created_at', '>=', now()->subSeconds(PhoneNotice::UNDO_DELAY_SECONDS * 3))
            ->delete();
    }

    /**
     * "Sam (admin) changed Pop set: added Valerie, put Jo on drums and 1 more", to the set's owner
     * when the jam's host or an admin changes a set they don't run. Grouped per editor while unseen
     * and recent. Does nothing for anyone else's changes, so actions call it for every change.
     * A change that reverses one still in the notice (`$reverses`, e.g. "added bass to Valerie" when
     * rubbing that part out) takes that one out instead.
     */
    public function setChanged(User $user, Set $set, string $change, ?string $reverses = null, ?string $as = null): void
    {
        if ($reverses !== null && $this->setChangeUndone($user, $set, $reverses)) {
            return;
        }

        $as ??= app(SetPolicy::class)->editsAs($user, $set->loadMissing(['jam', 'collaborators', 'owner']));
        $owner = $set->owner;

        if ($as === null || ! $this->canTell($owner, $user->person)) {
            return;
        }

        $key = NoticeType::SetChanged->value.':set:'.$set->id.':by:'.$user->person?->id;
        $recent = $this->recentSetChange($key);

        if ($recent !== null) {
            if (in_array($change, $recent->data['changes'] ?? [], true)) {
                return;
            }

            $recent->data = [...$recent->data, 'changes' => [...($recent->data['changes'] ?? []), $change]];
            $recent->save();

            return;
        }

        $data = [...self::aboutSet($set), 'as' => $as, 'changes' => [$change]];
        $notice = Notice::query()->create([
            'person_id' => $owner->id,
            'type' => NoticeType::SetChanged,
            'key' => $key,
            'data' => ['actor' => $user->person?->displayName(), 'actor_id' => $user->person?->id, ...$data],
        ]);

        $this->toPhone($owner, NoticeGroup::Sets, PhoneNotice::forNotice($notice, $this->where($data), $notice->url()));
    }

    /** Undo: takes the change back out of the owner's unseen notice, and the notice with it if it was the only one. */
    public function setChangeUndone(User $user, Set $set, string $change): bool
    {
        $notice = $this->recentSetChange(NoticeType::SetChanged->value.':set:'.$set->id.':by:'.$user->person?->id);
        $changes = $notice?->data['changes'] ?? [];
        $index = array_search($change, array_reverse($changes, true), true);

        if ($notice === null || $index === false) {
            return false;
        }

        unset($changes[$index]);

        if ($changes === []) {
            $notice->delete();

            return true;
        }

        $notice->data = [...$notice->data, 'changes' => array_values($changes)];
        $notice->save();

        return true;
    }

    /**
     * A change to who plays, in the owner's notice's words: "put Jo on drums on Valerie".
     */
    public static function whoPlays(string $change, Person $person, Slot $slot): string
    {
        $about = self::about($slot);
        $part = mb_strtolower($about['part']);

        return match ($change) {
            'put' => "put {$person->displayName()} on {$part} on {$about['song']}",
            'took' => "took {$person->displayName()} off {$part} on {$about['song']}",
            'asked' => "asked {$person->displayName()} to play {$part} on {$about['song']}",
            default => "stopped asking {$person->displayName()} to play {$part} on {$about['song']}",
        };
    }

    private function recentSetChange(string $key): ?Notice
    {
        return Notice::query()
            ->where('key', $key)
            ->unread()
            ->where('created_at', '>=', now()->subMinutes(self::GROUP_MINUTES))
            ->latest('id')
            ->first();
    }

    /** Takes a rubbed-out set out of unseen new-set notices, and the notice with it if it was the only one. */
    public function setGone(Set $set): void
    {
        Notice::query()->where('key', NoticeType::SetsAdded->value.':jam:'.$set->jam_id)->unread()->get()
            ->each(function (Notice $notice) use ($set): void {
                $sets = array_values(array_filter($notice->data['sets'] ?? [], fn (array $listed): bool => $listed['id'] !== $set->id));

                if ($sets === []) {
                    $notice->delete();

                    return;
                }

                $notice->data = [...$notice->data, 'sets' => $sets];
                $notice->save();
            });
    }

    /**
     * Takes back an unseen notice sent in the last few minutes, saying whether there was one: a
     * name put on and taken straight off again is a slip, not news.
     */
    public function retractRecent(string $key, int $minutes = 10): bool
    {
        return Notice::query()->where('key', $key)->unread()->where('created_at', '>=', now()->subMinutes($minutes))->delete() > 0;
    }

    /** Takes back unseen notices about something that was undone. */
    public function retract(string $key): void
    {
        Notice::query()->where('key', $key)->unread()->delete();
    }

    /**
     * People who'd want to hear about a new jam: members who joined, said they were going or
     * played at a jam within the last six months.
     *
     * @return Collection<int, Person>
     */
    public function activeMembers(): Collection
    {
        $since = now()->subMonths(self::ACTIVE_MONTHS);
        $recentJam = fn (Builder $jam) => $jam->where('starts_on', '>=', $since->toDateString());

        return Person::query()
            ->whereNotNull('user_id')
            ->whereNull('anonymised_at')
            ->where(fn (Builder $query) => $query
                ->where('created_at', '>=', $since)
                ->orWhereHas('attendances', fn (Builder $attendance) => $attendance->where('status', AttendanceStatus::Coming)->whereHas('jam', $recentJam))
                ->orWhereHas('slots', fn (Builder $slot) => $slot->whereHas('setSong.set.jam', $recentJam)))
            ->get();
    }

    /**
     * Everyone with a stake in a jam: going, or down for a part on it.
     *
     * @return Collection<int, Person>
     */
    public function peopleAt(Jam $jam): Collection
    {
        return Person::query()
            ->whereNotNull('user_id')
            ->whereNull('anonymised_at')
            ->where(fn (Builder $query) => $query
                ->whereHas('attendances', fn (Builder $attendance) => $attendance->where('jam_id', $jam->id)->where('status', AttendanceStatus::Coming))
                ->orWhereHas('slots', fn (Builder $slot) => $slot->whereHas('setSong.set', fn (Builder $set) => $set->where('jam_id', $jam->id))))
            ->get();
    }

    /** Tells the person on a slot they've been taken off it, unless they were only just put on. */
    public function takenOff(Slot $slot, ?Person $person, Person $actor): void
    {
        if ($person === null || $this->retractRecent(NoticeType::PutOn->value.':slot:'.$slot->id.':'.$person->id)) {
            return;
        }

        $this->tell($person, NoticeType::TakenOff, NoticeType::TakenOff->value.':slot:'.$slot->id.':'.$person->id, self::about($slot), $actor);
    }

    /**
     * Tells everyone whose name was on these slots that they've gone (a song or set rubbed out) or
     * moved (a set moved to another jam),
     * one notice each: "where you were on bass" or "where you were on 3 parts".
     *
     * @param  EloquentCollection<int, Slot>  $slots
     * @param  array<string, mixed>  $data
     */
    public function rubbedOut(EloquentCollection $slots, NoticeType $type, string $key, array $data, Person $actor): void
    {
        $slots->loadMissing(['person', 'part', 'setSong.song'])
            ->filter(fn (Slot $slot): bool => $slot->person !== null)
            ->groupBy('person_id')
            ->each(function (Collection $theirs) use ($type, $key, $data, $actor): void {
                $isWholeSet = in_array($type, [NoticeType::SetRubbedOut, NoticeType::SetMovedJam], true);
                $what = $isWholeSet && $theirs->count() > 1
                    ? $theirs->count().' parts'
                    : ($isWholeSet
                        ? mb_strtolower($theirs->first()->part->name).' on '.$theirs->first()->setSong->song->title
                        : $theirs->map(fn (Slot $slot): string => mb_strtolower($slot->part->name))->join(', ', ' and '));

                $this->tell($theirs->first()->person, $type, $key, [...$data, 'what' => $what], $actor);
            });
    }

    /**
     * "Sam left Backstage, so bass on Valerie is free", once per set, to whoever runs each set where
     * a removed member still had parts to play.
     *
     * @param  EloquentCollection<int, Slot>  $slots
     */
    public function memberLeft(EloquentCollection $slots, string $name, int $personId): void
    {
        $slots->loadMissing(['part', 'setSong.song', 'setSong.set.jam'])
            ->groupBy(fn (Slot $slot): int => $slot->setSong->set_id)
            ->each(function (Collection $onSet) use ($name, $personId): void {
                $first = $onSet->first();
                $set = $first->setSong->set;

                $this->tellRunners(
                    $set,
                    NoticeType::MemberLeft,
                    NoticeType::MemberLeft->value.':set:'.$set->id.':'.$personId,
                    [...self::about($first), 'name' => $name, 'count' => $onSet->count()],
                    except: [$personId],
                );
            });
    }

    /**
     * What a slot is, for a notice's words.
     *
     * @return array{part: string, song: string, set: string, set_id: int, jam: string|null, jam_id: int|null}
     */
    public static function about(Slot $slot): array
    {
        $slot->loadMissing(['part', 'setSong.song', 'setSong.set.jam']);
        $set = $slot->setSong->set;

        return [
            'part' => $slot->part->name,
            'song' => $slot->setSong->song->title,
            ...self::aboutSet($set),
        ];
    }

    /**
     * @return array{set: string, set_id: int, jam: string|null, jam_id: int|null}
     */
    public static function aboutSet(Set $set): array
    {
        $set->loadMissing('jam');

        return ['set' => $set->name, 'set_id' => $set->id, 'jam' => $set->jam?->name, 'jam_id' => $set->jam_id];
    }

    /**
     * @return Collection<int, Person>
     */
    private function runners(Set $set): Collection
    {
        $set->loadMissing(['owner', 'collaborators']);

        return collect([$set->owner, ...$set->collaborators])->filter()->unique('id')->values();
    }

    private function toPhone(Person $to, NoticeGroup $group, PhoneNotice $notice): void
    {
        $user = $to->loadMissing('user')->user;

        if ($user === null || ! $user->wantsOnPhone($group) || ! $user->pushSubscriptions()->exists()) {
            return;
        }

        $user->notify($notice);
    }

    /**
     * Where a notice is, under its words on a phone: "Priya's set · Friday jam".
     *
     * @param  array<string, mixed>  $data
     */
    private function where(array $data): ?string
    {
        $where = implode(' · ', array_filter([$data['set'] ?? null, $data['jam'] ?? null]));

        return $where === '' ? null : $where;
    }

    /** @phpstan-assert-if-true Person $to */
    /** Nothing about a finished jam is news: changes then are admins putting the record straight. */
    private function isFinishedJam(mixed $jamId): bool
    {
        return $jamId !== null && Jam::query()->whereKey($jamId)->where('status', JamStatus::Finished)->exists();
    }

    private function canTell(?Person $to, ?Person $actor): bool
    {
        return $to !== null
            && $to->user_id !== null
            && ! $to->isAnonymised()
            && $to->id !== $actor?->id
            && ! $to->loadMissing('user')->user?->isLockedOut();
    }
}
