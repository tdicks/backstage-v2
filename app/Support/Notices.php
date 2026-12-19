<?php

namespace App\Support;

use App\Enums\AttendanceStatus;
use App\Enums\NoticeType;
use App\Models\Jam;
use App\Models\Notice;
use App\Models\Person;
use App\Models\Set;
use App\Models\Slot;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection as EloquentCollection;
use Illuminate\Support\Collection;

/**
 * The one way notices are sent, always from the action that caused them. Nobody is told about
 * something they did themselves, guests and former members are never told, an Undo takes the
 * notice back if it hasn't been seen, and quick runs of sign-ups on a set become one notice.
 */
class Notices
{
    /** Sign-ups on a set within this many minutes of the first join the same notice. */
    private const int GROUP_MINUTES = 30;

    /** Members who haven't been to a jam (or joined) in this many months aren't told about new jams. */
    public const int ACTIVE_MONTHS = 6;

    /**
     * @param  array<string, mixed>  $data
     */
    public function tell(?Person $to, NoticeType $type, string $key, array $data, ?Person $actor = null): void
    {
        if (! $this->canTell($to, $actor)) {
            return;
        }

        Notice::query()->create([
            'person_id' => $to->id,
            'type' => $type,
            'key' => $key,
            'data' => ['actor' => $actor?->displayName(), ...$data],
        ]);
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

    /** "Jo signed up for drums on Valerie", grouped per set while unseen and recent. */
    public function signedUp(Slot $slot, Person $who): void
    {
        $about = self::about($slot);
        $set = $slot->setSong->set;
        $key = NoticeType::SignedUp->value.':set:'.$set->id;
        $signUp = ['name' => $who->displayName(), 'part' => $about['part'], 'song' => $about['song']];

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

            Notice::query()->create([
                'person_id' => $runner->id,
                'type' => NoticeType::SignedUp,
                'key' => $key,
                'data' => [...$about, 'sign_ups' => [$signUp]],
            ]);
        }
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
     * Tells everyone whose name was on these slots that they've gone (a song or set rubbed out),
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
                $what = $type === NoticeType::SetRubbedOut && $theirs->count() > 1
                    ? $theirs->count().' parts'
                    : ($type === NoticeType::SetRubbedOut
                        ? mb_strtolower($theirs->first()->part->name).' on '.$theirs->first()->setSong->song->title
                        : $theirs->map(fn (Slot $slot): string => mb_strtolower($slot->part->name))->join(', ', ' and '));

                $this->tell($theirs->first()->person, $type, $key, [...$data, 'what' => $what], $actor);
            });
    }

    /**
     * What a slot is, for a notice's words.
     *
     * @return array{part: string, song: string, set: string, jam: string|null, jam_id: int|null}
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
     * @return array{set: string, jam: string|null, jam_id: int|null}
     */
    public static function aboutSet(Set $set): array
    {
        $set->loadMissing('jam');

        return ['set' => $set->name, 'jam' => $set->jam?->name, 'jam_id' => $set->jam_id];
    }

    /**
     * @return Collection<int, Person>
     */
    private function runners(Set $set): Collection
    {
        $set->loadMissing(['owner', 'collaborators']);

        return collect([$set->owner, ...$set->collaborators])->filter()->unique('id')->values();
    }

    /** @phpstan-assert-if-true Person $to */
    private function canTell(?Person $to, ?Person $actor): bool
    {
        return $to !== null && $to->user_id !== null && ! $to->isAnonymised() && $to->id !== $actor?->id;
    }
}
