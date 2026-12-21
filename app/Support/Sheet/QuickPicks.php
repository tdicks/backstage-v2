<?php

namespace App\Support\Sheet;

use App\Enums\JamStatus;
use App\Models\Attendance;
use App\Models\Person;
use App\Models\Slot;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Str;

/**
 * The few members "Who's playing?" suggests for a part, each with a few words on why, in this
 * order: people who've played the song before (latest first), people on this part in your other
 * sets (latest first), then people who play the part. While the jam is on, anyone checked in
 * (guests too) is offered as "Here tonight", and people who are here come first. Someone not going
 * to this jam goes last. An experiment: tune the order here, nowhere else.
 */
class QuickPicks
{
    public const int LIMIT = 4;

    /**
     * Someone on a clashing part on this song is still offered, with what moving them frees.
     *
     * @return Collection<int, array{person: Person, reason: string, frees: string|null}>
     */
    public function for(Slot $slot, Person $viewer): Collection
    {
        Slot::loadForSheet($slot);
        $set = $slot->setSong->set;
        $partName = Str::lower($slot->part->name);
        /** @var array<int, string> $reasons */
        $reasons = [];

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
                ->each(function (int $personId) use (&$reasons): void {
                    $reasons[$personId] ??= 'Here tonight';
                });
        }

        $skip = collect([$viewer->id, $slot->person_id])->merge($slot->asks->pluck('person_id'))->filter()->all();
        $reasons = array_diff_key($reasons, array_flip($skip));

        $people = Person::query()
            ->whereKey(array_keys($reasons))
            ->where(fn (Builder $query) => $isOn
                ? $query->whereNotNull('user_id')->orWhereHas('attendances', fn (Builder $here) => $here->where('jam_id', $set->jam_id)->whereNotNull('checked_in_at'))
                : $query->whereNotNull('user_id'))
            ->whereNull('anonymised_at')
            ->whereNull('merged_into_person_id')
            ->with(['attendances' => fn ($query) => $query->where('jam_id', $set->jam_id)])
            ->get()
            ->keyBy('id');

        return collect($reasons)
            ->map(function (string $reason, int $personId) use ($people, $slot): ?array {
                if (! $people->has($personId) || $slot->partProblemFor($people[$personId], '', swapping: true) !== null) {
                    return null;
                }

                $frees = Slot::partsInWords($slot->clashingSlotsFor($people[$personId]));

                return $frees === ''
                    ? ['person' => $people[$personId], 'reason' => $reason, 'frees' => null]
                    : ['person' => $people[$personId], 'reason' => 'On '.$frees, 'frees' => $frees];
            })
            ->filter()
            ->values()
            ->sortBy(fn (array $pick, int $index): array => [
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
