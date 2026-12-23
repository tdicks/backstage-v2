<?php

namespace App\Support;

use App\Enums\AttendanceStatus;
use App\Enums\JamStatus;
use App\Models\Attendance;
use App\Models\Jam;
use App\Models\Notice;
use App\Models\Person;
use App\Models\Slot;
use App\Models\SlotAsk;
use App\Models\SwapAsk;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

/**
 * What Home shows one person: asks waiting on their answer, their next jam and their parts in it,
 * open parts they could fill, and what changed since they last looked. Needs-you items are worked
 * out from the sheet as it is now, so an ask that's answered or withdrawn simply isn't there.
 */
class Home
{
    /** How many gaps Home lists; the rest are a count. */
    public const int GAPS_SHOWN = 3;

    /** How many unseen notices Home lists. */
    private const int NOTICES_SHOWN = 20;

    /**
     * Asks for your part and asks to play, oldest first, on sets not yet played.
     *
     * An ask to play says which of your parts on the song it would free ("keys"), or null.
     *
     * @return list<array{kind: 'swap-ask'|'slot-ask', id: int, slot_id: int, from: string, part: string, song: string, set_id: int, set: string, jam_id: int|null, jam: string|null, would_free: string|null}>
     */
    public function needsYou(Person $person): array
    {
        $onSheet = fn (Builder $slot) => $slot->whereHas('setSong.set');
        $with = ['person', 'slot.part', 'slot.setSong.song', 'slot.setSong.set.jam', 'slot.setSong.slots.part'];

        $swapAsks = SwapAsk::query()
            ->where('holder_person_id', $person->id)
            ->whereNull('accepted_at')
            ->whereHas('slot', fn (Builder $slot) => $onSheet($slot)->where('person_id', $person->id))
            ->with($with)
            ->get()
            ->map(fn (SwapAsk $ask): array => ['kind' => 'swap-ask', 'ask' => $ask, 'from' => $ask->person, 'at' => $ask->created_at]);

        $slotAsks = SlotAsk::query()
            ->where('person_id', $person->id)
            ->whereHas('slot', fn (Builder $slot) => $onSheet($slot)->where(fn (Builder $holder) => $holder->whereNull('person_id')->orWhere('person_id', '!=', $person->id)))
            ->with(['askedBy', ...array_slice($with, 1)])
            ->get()
            ->map(fn (SlotAsk $ask): array => ['kind' => 'slot-ask', 'ask' => $ask, 'from' => $ask->askedBy, 'at' => $ask->created_at]);

        return $swapAsks->concat($slotAsks)
            ->reject(fn (array $item): bool => $item['ask']->slot->setSong->set->isPlayed())
            ->sortBy('at')
            ->map(function (array $item) use ($person): array {
                $slot = $item['ask']->slot;
                $set = $slot->setSong->set;
                $wouldFree = $item['kind'] === 'slot-ask' ? Slot::partsInWords($slot->clashingSlotsFor($person)) : '';

                return [
                    'kind' => $item['kind'],
                    'id' => $item['ask']->id,
                    'slot_id' => $slot->id,
                    'from' => $item['from']->displayName(),
                    'part' => $slot->part->name,
                    'song' => $slot->setSong->song->title,
                    'set_id' => $set->id,
                    'set' => $set->name,
                    'jam_id' => $set->jam_id,
                    'jam' => $set->jam?->name,
                    'would_free' => $wouldFree === '' ? null : $wouldFree,
                ];
            })
            ->values()
            ->all();
    }

    /**
     * The next jam you're going to or down to play at, or failing that the next jam on the sheet,
     * with your parts in it.
     *
     * @return array{jam: Jam, parts: list<array{slot_id: int, part: string, song: string, set_id: int, set: string, is_your_set: bool}>, going: Collection<int, Attendance>}|null
     */
    public function nextJam(Person $person): ?array
    {
        $upcoming = Jam::query()
            ->withListCounts()
            ->where('status', '!=', JamStatus::Finished)
            ->where('starts_on', '>=', today()->toDateString())
            ->orderBy('starts_on')
            ->orderBy('id');

        $yours = (clone $upcoming)->where(fn (Builder $jam) => $jam
            ->whereHas('attendances', fn (Builder $attendance) => $attendance->where('person_id', $person->id)->where('status', AttendanceStatus::Coming))
            ->orWhereHas('sets.setSongs.slots', fn (Builder $slot) => $slot->where('person_id', $person->id)));

        $jam = $yours->first() ?? (clone $upcoming)->whereDoesntHave('attendances', fn (Builder $attendance) => $attendance->where('person_id', $person->id)->where('status', AttendanceStatus::NotComing))->first();

        if ($jam === null) {
            return null;
        }

        $jam->loadCount('sets')->load(['venue', 'attendances' => fn ($query) => $query->where('person_id', $person->id)]);

        $slots = Slot::query()
            ->where('person_id', $person->id)
            ->whereHas('setSong.set', fn (Builder $set) => $set->where('jam_id', $jam->id))
            ->with(['part', 'setSong.song', 'setSong.set'])
            ->get()
            ->sortBy(fn (Slot $slot): array => [$slot->setSong->set->position, $slot->setSong->position, $slot->position]);

        $jam->setAttribute('your_song_count', $slots->unique('set_song_id')->count());

        return [
            'jam' => $jam,
            'going' => Attendance::query()->where('jam_id', $jam->id)->where('status', AttendanceStatus::Coming)->with('person')->get(),
            'parts' => $slots->map(fn (Slot $slot): array => [
                'slot_id' => $slot->id,
                'part' => $slot->part->name,
                'song' => $slot->setSong->song->title,
                'set_id' => $slot->setSong->set_id,
                'set' => $slot->setSong->set->name,
                'is_your_set' => $slot->setSong->set->owner_person_id === $person->id,
            ])->values()->all(),
        ];
    }

    /**
     * Open parts you play, on sets taking sign-ups at jams you haven't said "Not going" to, that
     * you could put your name in now. Soonest jam first.
     *
     * @return Collection<int, Slot>
     */
    public function gaps(User $user, Person $person): Collection
    {
        $partIds = DB::table('person_parts')->where('person_id', $person->id)->pluck('part_id');

        if ($partIds->isEmpty()) {
            return new Collection;
        }

        return Slot::query()
            ->whereNull('person_id')
            ->whereIn('part_id', $partIds)
            ->whereHas('setSong.set', fn (Builder $set) => $set
                ->where('is_taking_names', true)
                ->whereNull('played_at')
                ->whereHas('jam', fn (Builder $jam) => $jam
                    ->where('status', '!=', JamStatus::Finished)
                    ->where('is_taking_names', true)
                    ->where('starts_on', '>=', today()->toDateString())
                    ->whereDoesntHave('attendances', fn (Builder $attendance) => $attendance->where('person_id', $person->id)->where('status', AttendanceStatus::NotComing))))
            ->with(['part', 'asks', 'setSong.song', 'setSong.slots.part', 'setSong.set.jam', 'setSong.set.owner', 'setSong.set.collaborators'])
            ->get()
            ->filter(fn (Slot $slot): bool => Gate::forUser($user)->inspect('signUp', $slot)->allowed())
            ->sortBy(fn (Slot $slot): array => [$slot->setSong->set->jam->starts_on->toDateString(), $slot->setSong->set->position, $slot->setSong->position, $slot->position])
            ->values();
    }

    /**
     * Notices not yet cleared, newest first.
     *
     * @return Collection<int, Notice>
     */
    public function since(Person $person): Collection
    {
        return Notice::withCurrentNames(Notice::query()->where('person_id', $person->id)->unread()->latest('id')->limit(self::NOTICES_SHOWN)->get());
    }
}
