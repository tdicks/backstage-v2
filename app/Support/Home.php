<?php

namespace App\Support;

use App\Enums\AttendanceStatus;
use App\Enums\JamStatus;
use App\Models\Jam;
use App\Models\Notice;
use App\Models\Person;
use App\Models\Slot;
use App\Models\SlotAsk;
use App\Models\SlotInterest;
use App\Models\SwapAsk;
use App\Models\User;
use App\Support\Suggestions\PartSuggestions;
use App\Support\Suggestions\PlayerProfile;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;

/**
 * What Home shows one person: asks waiting on their answer, their next jam and their parts in it,
 * open parts they could fill, and what changed since they last looked. Needs-you items are worked
 * out from the sheet as it is now, so an ask that's answered or withdrawn simply isn't there.
 */
class Home
{
    public function __construct(private OpenParts $openParts, private PartSuggestions $suggestions) {}

    /** Sets Home's "Parts you could play" shows (agreed 2026-12-28); the rest are on the page of their own. */
    public const int GAP_SETS_SHOWN = 5;

    /** Songs shown on each of those sets; the rest are "1 more song". */
    public const int GAP_SONGS_SHOWN = 3;

    /** How many unseen notices Home lists. */
    private const int NOTICES_SHOWN = 20;

    /** Seen notices shown under "Earlier" (agreed 2026-12-29). */
    private const int EARLIER_SHOWN = 2;

    /**
     * Asks for your part, asks to play, and free parts you said you're interested in, oldest first,
     * on sets not yet played. A free part's `id` is its slot's, and it has no `from`; `is_still_free`
     * when it was already free when you said you're interested ("still free", not "free").
     *
     * An ask to play, or a free part, says which of your parts on the song it would free ("keys"), or null.
     *
     * @return list<array{kind: 'swap-ask'|'slot-ask'|'free-part', id: int, slot_id: int, version: int, is_still_free: bool, from: string|null, part: string, song: string, set_id: int, set: string, jam_id: int|null, jam: string|null, would_free: string|null}>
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

        // Free parts you said you're interested in, on sets still taking names (agreed 2026-12-21).
        $freeParts = SlotInterest::query()
            ->where('person_id', $person->id)
            ->whereHas('slot', fn (Builder $slot) => $onSheet($slot)->whereNull('person_id')->whereHas('setSong', fn (Builder $setSong) => $setSong->whereNull('played_at')->whereNull('skipped_at'))->whereHas('setSong.set', fn (Builder $set) => $set
                ->where('is_taking_names', true)
                ->whereNull('played_at')
                ->where(fn (Builder $jam) => $jam->whereNull('jam_id')->orWhereHas('jam', fn (Builder $onJam) => $onJam
                    ->where('status', '!=', JamStatus::Finished)
                    ->where('is_taking_names', true)))))
            ->with(array_slice($with, 1))
            ->get()
            ->map(fn (SlotInterest $interest): array => ['kind' => 'free-part', 'ask' => $interest, 'from' => null, 'at' => $interest->slot->updated_at]);

        return $swapAsks->concat($slotAsks)
            ->concat($freeParts)
            ->reject(fn (array $item): bool => $item['ask']->slot->setSong->set->isPlayed())
            ->sortBy('at')
            ->map(function (array $item) use ($person): array {
                $slot = $item['ask']->slot;
                $set = $slot->setSong->set;
                $wouldFree = $item['kind'] !== 'swap-ask' ? Slot::partsInWords($slot->clashingSlotsFor($person)) : '';

                return [
                    'kind' => $item['kind'],
                    'id' => $item['kind'] === 'free-part' ? $slot->id : $item['ask']->id,
                    'slot_id' => $slot->id,
                    'version' => (int) $slot->version,
                    'is_still_free' => $item['kind'] === 'free-part' && $item['ask']->came_free_at === null,
                    'from' => $item['from']?->displayName(),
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
     * @return array{jam: Jam, parts: list<array{slot_id: int, part: string, song: string, set_id: int, set: string, is_your_set: bool}>}|null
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
        JamCards::attach(collect([$jam]), $person);

        return [
            'jam' => $jam,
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
     * Open parts you play that you could put your name in now, the same as Parts you could play
     * (`OpenParts`) on your parts only, best for you first (agreed 2026-12-30): what you know and
     * have played, with one line saying why under each song (by set song id).
     *
     * Sets come with their best score (`set_scores`, by set id) for Home to order them by, ties
     * keeping the usual order.
     *
     * @return array{slots: Collection<int, Slot>, reasons: array<int, string>, set_scores: array<int, float>}
     */
    public function gaps(User $user, Person $person): array
    {
        $partIds = DB::table('person_parts')->where('person_id', $person->id)->pluck('part_id')->map(fn ($id): int => (int) $id)->all();

        if ($partIds === []) {
            return ['slots' => new Collection, 'reasons' => [], 'set_scores' => []];
        }

        $slots = new Collection($this->openParts->for($user, $person)->filter(fn (Slot $slot): bool => in_array($slot->part_id, $partIds, true))->values()->all());

        // Off in Preferences: the parts you play, soonest jam first, using nothing else about you.
        if (! $user->suggestions) {
            return ['slots' => $slots, 'reasons' => [], 'set_scores' => []];
        }

        $scores = $this->suggestions->score($slots, PlayerProfile::for($person), $person->id);
        $reasons = [];

        foreach ($slots->sortByDesc(fn (Slot $slot): float => $scores[$slot->id]['score']) as $slot) {
            $reasons[$slot->set_song_id] ??= $scores[$slot->id]['reason'];
        }

        return [
            'slots' => new Collection(PartSuggestions::bestFirst($slots, $scores)->all()),
            'reasons' => array_filter($reasons, fn (?string $reason): bool => $reason !== null),
            'set_scores' => $slots->groupBy(fn (Slot $slot): int => $slot->setSong->set_id)
                ->map(fn (Collection $open): float => (float) $open->max(fn (Slot $slot): float => $scores[$slot->id]['score']))
                ->all(),
        ];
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

    /**
     * The latest notices already seen, for "Earlier" under the new ones (agreed 2026-12-29).
     *
     * @return Collection<int, Notice>
     */
    public function earlier(Person $person): Collection
    {
        return Notice::withCurrentNames(Notice::query()->where('person_id', $person->id)->whereNotNull('read_at')->latest('id')->limit(self::EARLIER_SHOWN)->get());
    }

    /** When they last left Home, which marks what they saw there as seen: "Since your last visit · Mon 21:40". */
    public function lastVisitAt(Person $person): ?CarbonImmutable
    {
        $at = Notice::query()->where('person_id', $person->id)->max('read_at');

        return $at === null ? null : CarbonImmutable::parse($at);
    }
}
