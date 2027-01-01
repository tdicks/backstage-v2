<?php

namespace App\Support\Sheet;

use App\Enums\AttendanceStatus;
use App\Enums\JamStatus;
use App\Models\Attendance;
use App\Models\Person;
use App\Models\Slot;
use App\Support\RunningOrder;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Str;

/**
 * The few people "Who's playing?" suggests for a part, each with a few words on why, in this
 * order: on the jam's day, people already on this part on another song of the jam ("Lead guitar
 * on Paranoid tonight", agreed 2026-12-27); people who've played the song before (latest first);
 * people on this part in your other sets (latest first); then people who play the part. While the
 * jam is on, anyone checked in is offered as "Here tonight", and people who are here come first.
 * Guests are offered when they're going to or here at this jam. Someone not going goes last.
 * On a free part, anyone who said "I'm interested" comes first, tagged (agreed 2027-01-01).
 * An experiment: tune the order here, nowhere else.
 */
class QuickPicks
{
    public const int LIMIT = 4;

    /**
     * Someone on a clashing part on this song is still offered, with what moving them frees.
     *
     * @return Collection<int, array{person: Person, reason: string, frees: string|null, is_interested: bool}>
     */
    public function for(Slot $slot, Person $viewer): Collection
    {
        Slot::loadForSheet($slot);
        $set = $slot->setSong->set;
        $partName = Str::lower($slot->part->name);
        /** @var array<int, string> $reasons */
        $reasons = [];

        if ($set->jam !== null && RunningOrder::isTheDay($set->jam)) {
            $tonight = $this->otherSlots($slot)
                ->where('sets.jam_id', $set->jam_id)
                ->where('slots.part_id', $slot->part_id)
                ->join('songs', 'songs.id', '=', 'set_songs.song_id')
                ->orderBy('sets.position')
                ->orderBy('set_songs.position')
                ->get(['slots.person_id', 'songs.title']);

            foreach ($tonight as $row) {
                $reasons[$row->person_id] ??= Str::ucfirst($partName).' on '.$row->getAttribute('title').' '.$set->jam->dayWord();
            }
        }

        $played = $this->otherSlots($slot)
            ->where('set_songs.song_id', $slot->setSong->song_id)
            ->where('jams.starts_on', '<', today())
            ->orderByDesc('jams.starts_on')
            ->get(['slots.person_id', 'jams.starts_on']);

        foreach ($played as $row) {
            $reasons[$row->person_id] ??= 'Played this in '.$this->month(Carbon::parse($row->getAttribute('starts_on')));
        }

        $yours = $this->otherSlots($slot)
            ->where('slots.part_id', $slot->part_id)
            ->where('sets.owner_person_id', $viewer->id)
            ->where('sets.id', '!=', $set->id)
            ->orderByDesc('jams.starts_on')
            ->orderByDesc('sets.id')
            ->get(['slots.person_id', 'sets.id as set_id']);
        $lastSetId = $yours->first()?->getAttribute('set_id');

        foreach ($yours as $row) {
            $reasons[$row->person_id] ??= $row->getAttribute('set_id') === $lastSetId
                ? "On {$partName} in your last set"
                : "On {$partName} in one of your sets";
        }

        Person::query()
            ->whereHas('parts', fn (Builder $query) => $query->whereKey($slot->part_id))
            ->orderBy('name')
            ->limit(20)
            ->pluck('id')
            ->each(function (int $personId) use (&$reasons, $partName): void {
                $reasons[$personId] ??= 'Plays '.$partName;
            });

        $isOn = $set->jam?->status === JamStatus::InSession;

        if ($isOn) {
            Attendance::query()
                ->where('jam_id', $set->jam_id)
                ->whereNotNull('checked_in_at')
                ->orderBy('checked_in_at')
                ->pluck('person_id')
                ->each(function (int $personId) use (&$reasons, $set): void {
                    $reasons[$personId] ??= 'Here '.$set->jam?->dayWord();
                });
        }

        /** @var list<int> $interested */
        $interested = $slot->person_id === null ? $slot->interests->pluck('person_id')->all() : [];

        foreach ($interested as $personId) {
            $reasons[$personId] ??= 'Might play '.$partName;
        }

        $skip = collect([$viewer->id, $slot->person_id])->merge($slot->asks->pluck('person_id'))->filter()->all();
        $reasons = array_diff_key($reasons, array_flip($skip));

        $people = Person::query()
            ->whereKey(array_keys($reasons))
            ->where(fn (Builder $query) => $set->jam_id === null
                ? $query->whereNotNull('user_id')
                : $query->whereNotNull('user_id')->orWhereHas('attendances', fn (Builder $at) => $at
                    ->where('jam_id', $set->jam_id)
                    ->where(fn (Builder $going) => $going->whereNotNull('checked_in_at')->orWhere('status', AttendanceStatus::Coming->value))))
            ->whereNull('anonymised_at')
            ->whereNull('merged_into_person_id')
            ->seenBy($viewer->user)
            ->with(['attendances' => fn ($query) => $query->where('jam_id', $set->jam_id)])
            ->get()
            ->keyBy('id');

        return collect($reasons)
            ->map(function (string $reason, int $personId) use ($people, $slot, $interested): ?array {
                if (! $people->has($personId) || $slot->partProblemFor($people[$personId], '', swapping: true) !== null) {
                    return null;
                }

                $frees = Slot::partsInWords($slot->clashingSlotsFor($people[$personId]));

                $isInterested = in_array($personId, $interested, true);

                return $frees === ''
                    ? ['person' => $people[$personId], 'reason' => $reason, 'frees' => null, 'is_interested' => $isInterested]
                    : ['person' => $people[$personId], 'reason' => 'On '.$frees, 'frees' => $frees, 'is_interested' => $isInterested];
            })
            ->filter()
            ->values()
            ->sortBy(fn (array $pick, int $index): array => [
                $pick['is_interested'] ? 0 : 1,
                $isOn && $pick['person']->attendances->first()?->checked_in_at === null ? 1 : 0,
                $pick['person']->attendances->first()?->status->value === 'not_coming' ? 1 : 0,
                $index,
            ])
            ->take(self::LIMIT)
            ->values();
    }

    /**
     * Other slots with a name down, on songs, sets and jams that haven't been rubbed out.
     *
     * @return Builder<Slot>
     */
    private function otherSlots(Slot $slot): Builder
    {
        return Slot::query()
            ->join('set_songs', 'set_songs.id', '=', 'slots.set_song_id')
            ->join('sets', 'sets.id', '=', 'set_songs.set_id')
            ->join('jams', 'jams.id', '=', 'sets.jam_id')
            ->whereNull('set_songs.deleted_at')
            ->whereNull('sets.deleted_at')
            ->whereNull('jams.deleted_at')
            ->whereNotNull('slots.person_id')
            ->where('slots.id', '!=', $slot->id);
    }

    private function month(Carbon $date): string
    {
        return $date->year === today()->year ? $date->format('F') : $date->format('F Y');
    }
}
