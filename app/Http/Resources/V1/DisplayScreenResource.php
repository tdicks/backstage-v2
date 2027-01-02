<?php

namespace App\Http\Resources\V1;

use App\Actions\Displays\DisplayLogo;
use App\Enums\AttendanceStatus;
use App\Enums\JamStatus;
use App\Models\Display;
use App\Models\FreeJamPlayer;
use App\Models\Jam;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Support\RunningOrder;
use Carbon\CarbonImmutable;
use chillerlan\QRCode\QRCode;
use chillerlan\QRCode\QROptions;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Collection;

/**
 * What a display by the stage shows (agreed 2026-12-26, mock-up
 * https://claude.ai/artifact/KHMYqMqL2wbwpBdNf1a4vH): the logo, or on the jam's day the jam with its
 * running order still to come, the people on each set and the parts still open; while it's live,
 * the song on now (or "Between sets") and Can you jump on?. No times, and nothing that needs a tap.
 *
 * @mixin Display
 */
class DisplayScreenResource extends JsonResource
{
    /**
     * @return array{logo_url: string|null, jam: array{id: int, name: string, venue: string|null, start_time: string|null, day_word: 'tonight'|'today', status: 'upcoming'|'in_session'|'finished', open_parts: int, sign_up_qr: string, last_orders: array{time: string, at: string}|null, stage: array{kind: 'song'|'free_jam'|'between', label: string, title: string, artist: string|null, crew: list<array{part: string, name: string|null}>, people: list<string>, progress: string|null}|null, sets: list<array{id: int, name: string, people: list<string>, open: string|null}>, jump_on: list<array{parts: string, song: string, set: string, when: 'this set'|null}>}|null}
     */
    public function toArray(Request $request): array
    {
        $jam = $this->jamToday();

        return [
            'logo_url' => app(DisplayLogo::class)->url(),
            'jam' => $jam === null ? null : $this->jam($jam),
        ];
    }

    /**
     * @return array{id: int, name: string, venue: string|null, start_time: string|null, day_word: 'tonight'|'today', status: 'upcoming'|'in_session'|'finished', open_parts: int, sign_up_qr: string, last_orders: array{time: string, at: string}|null, stage: array{kind: 'song'|'free_jam'|'between', label: string, title: string, artist: string|null, crew: list<array{part: string, name: string|null}>, people: list<string>, progress: string|null}|null, sets: list<array{id: int, name: string, people: list<string>, open: string|null}>, jump_on: list<array{parts: string, song: string, set: string, when: 'this set'|null}>}
     */
    private function jam(Jam $jam): array
    {
        $jam->load(['venue', 'attendances', 'sets.owner', 'sets.collaborators', 'sets.freeJamPlayers.person', 'sets.setSongs.song', 'sets.setSongs.slots.person', 'sets.setSongs.slots.part']);
        $toCome = RunningOrder::sets($jam)->filter(fn (Set $set): bool => RunningOrder::isStillToCome($set))->values();
        $isLive = $jam->status === JamStatus::InSession;
        $onStage = $isLive ? RunningOrder::onStage($jam) : null;
        $now = $isLive ? RunningOrder::now($jam) : null;
        // A free jam on stage (user decision 2027-01-02): a set with no songs, shown by its name.
        $freeJam = $onStage?->isFreeJam() === true ? $onStage : null;

        // While it's live, the band at the top is the song on now, a free jam, or "Between sets" until
        // the host starts the next one; the list below is the sets still to come, in sheet order with
        // no places: the order is the host's and can change until they start a set (user decision 2027-01-01).
        $queue = $toCome->reject(fn (Set $set): bool => $set->id === $onStage?->id)->sortBy(fn (Set $set): array => [$set->position, $set->id])->values();
        $isBetweenSets = $isLive && $now === null && $freeJam === null && $queue->isNotEmpty();

        return [
            'id' => $jam->id,
            'name' => $jam->name,
            'venue' => $jam->venue?->name,
            'start_time' => $jam->startTimeForPeople(),
            'day_word' => $jam->dayWord(),
            'status' => $jam->status->value,
            'open_parts' => (int) $toCome->sum(fn (Set $set): int => $this->openSlots($set)->count()),
            'sign_up_qr' => $this->qr(url("/jams/{$jam->id}")),
            'last_orders' => $this->lastOrders($jam),
            'stage' => ! $isLive ? null : $this->stage($jam, $onStage, $now, $freeJam, $isBetweenSets),
            'sets' => $queue->map(fn (Set $set): array => [
                'id' => $set->id,
                'name' => $set->name,
                'people' => $this->people($set),
                'open' => $this->openInWords($set),
            ])->all(),
            'jump_on' => $isLive ? $this->jumpOn($jam, $onStage, $now, $toCome) : [],
        ];
    }

    /**
     * The band at the top while the jam is live: the song on now and who's playing it, a free jam,
     * or "Between sets · Next set soon" until the host starts the next one.
     *
     * @return array{kind: 'song'|'free_jam'|'between', label: string, title: string, artist: string|null, crew: list<array{part: string, name: string|null}>, people: list<string>, progress: string|null}|null
     */
    private function stage(Jam $jam, ?Set $onStage, ?SetSong $now, ?Set $freeJam, bool $isBetweenSets): ?array
    {
        if ($now !== null && $onStage !== null) {
            $songs = $onStage->setSongs->values();

            return [
                'kind' => 'song',
                'label' => $onStage->name,
                'title' => $now->song->title,
                'artist' => $now->song->artist,
                'crew' => $now->slots->map(fn (Slot $slot): array => ['part' => $slot->part->name, 'name' => $slot->person?->name])->values()->all(),
                'people' => [],
                'progress' => ($songs->search(fn (SetSong $setSong): bool => $setSong->id === $now->id) + 1).' of '.$songs->count().' in '.$onStage->name,
            ];
        }

        if ($freeJam !== null) {
            // Its description sits where a song's artist would, and the room is never told how long is left.
            return ['kind' => 'free_jam', 'label' => 'Free jam', 'title' => $freeJam->name, 'artist' => $freeJam->description, 'crew' => [], 'people' => $this->people($freeJam), 'progress' => null];
        }

        if (! $isBetweenSets) {
            return null;
        }

        // Not who's next: that waits until the host presses Start (user decision 2027-01-01).
        $done = $onStage ?? RunningOrder::sets($jam)->filter(fn (Set $set): bool => $set->played_at !== null)->last();

        return [
            'kind' => 'between',
            'label' => 'Between sets',
            'title' => 'Next set soon',
            'artist' => null,
            'crew' => [],
            'people' => [],
            'progress' => $done !== null ? "{$done->name} done" : null,
        ];
    }

    /**
     * Can you jump on? (agreed 2026-12-26): songs still to come missing one or two parts, singles
     * first, then in the order they'll play; up to four. Someone who said they're not coming counts
     * as missing; someone not checked in yet doesn't. Parts and songs only, no names.
     *
     * @param  Collection<int, Set>  $toCome
     * @return list<array{parts: string, song: string, set: string, when: 'this set'|null}>
     */
    private function jumpOn(Jam $jam, ?Set $onStage, ?SetSong $now, Collection $toCome): array
    {
        $notComing = $jam->attendances->where('status', AttendanceStatus::NotComing)->pluck('person_id')->all();
        $order = 0;

        return $toCome
            ->filter(fn (Set $set): bool => $set->is_taking_names)
            ->flatMap(function (Set $set) use ($onStage, $now, $notComing, &$order): array {
                $songs = $set->setSongs->values();
                $from = $set->id === $onStage?->id && $now !== null ? $songs->search(fn (SetSong $setSong): bool => $setSong->id === $now->id) + 1 : 0;

                return $songs->slice($from)
                    ->filter(fn (SetSong $setSong): bool => $setSong->isAvailable())
                    ->map(function (SetSong $setSong) use ($set, $onStage, $notComing, &$order): array {
                        $missing = $setSong->slots->filter(fn (Slot $slot): bool => $slot->isFree() || in_array($slot->person_id, $notComing, true))->values();

                        return [
                            'missing' => $missing,
                            'order' => $order++,
                            'song' => $setSong->song->title,
                            'set' => $set->name,
                            // "this set" only: which set is next waits for the host (user decision 2027-01-01).
                            'when' => $set->id === $onStage?->id ? 'this set' : null,
                        ];
                    })
                    ->all();
            })
            ->filter(fn (array $song): bool => in_array($song['missing']->count(), [1, 2], true))
            ->sortBy([fn (array $a, array $b): int => $a['missing']->count() <=> $b['missing']->count(), fn (array $a, array $b): int => $a['order'] <=> $b['order']])
            ->take(4)
            ->map(fn (array $song): array => [
                'parts' => ucfirst(Slot::partsInWords($song['missing'])),
                'song' => $song['song'],
                'set' => $song['set'],
                'when' => $song['when'],
            ])
            ->values()
            ->all();
    }

    /**
     * Last orders at the venue's bar tonight, as a moment the laptop can count down to: on the jam's
     * day, or the next morning when it's earlier than the start (agreed 2026-12-26).
     *
     * @return array{time: string, at: string}|null
     */
    private function lastOrders(Jam $jam): ?array
    {
        $time = $jam->venue?->lastOrdersForPeople();

        if ($time === null) {
            return null;
        }

        $at = CarbonImmutable::parse($jam->starts_on->toDateString().' '.$time, (string) config('app.jam_timezone'));

        if ($at->lessThan(RunningOrder::goesLiveAt($jam))) {
            $at = $at->addDay();
        }

        return ['time' => $time, 'at' => $at->toIso8601String()];
    }

    /** A QR code for the jam's page, as an SVG data address the screen can show as an image. */
    private function qr(string $url): string
    {
        return (string) (new QRCode(new QROptions(['outputBase64' => true, 'addQuietzone' => true])))->render($url);
    }

    /**
     * Everyone on the set, as on the sheet: who runs it, then whoever's on a part.
     *
     * @return list<string>
     */
    private function people(Set $set): array
    {
        // A free jam: whoever the host put on it, not the host who added it (user decision 2027-01-02).
        if ($set->isFreeJam()) {
            return $set->freeJamPlayers->map(fn (FreeJamPlayer $player): string => $player->displayName())->values()->all();
        }

        return collect([$set->owner])
            ->merge($set->collaborators)
            ->merge($set->setSongs->filter(fn (SetSong $setSong): bool => $setSong->isAvailable())->flatMap(fn (SetSong $setSong) => $setSong->slots->pluck('person')))
            ->filter()
            ->unique(fn (Person $person): int => $person->id)
            ->map(fn (Person $person): string => $person->name)
            ->values()
            ->all();
    }

    /**
     * Free parts on songs still to come, on sets taking names.
     *
     * @return Collection<int, Slot>
     */
    private function openSlots(Set $set): Collection
    {
        if (! $set->is_taking_names) {
            return collect();
        }

        return $set->setSongs
            ->filter(fn (SetSong $setSong): bool => $setSong->isAvailable())
            ->flatMap(fn (SetSong $setSong) => $setSong->slots->filter(fn (Slot $slot): bool => $slot->isFree()))
            ->values();
    }

    /** "vocals open", "vocals and drums open", or "3 parts open". */
    private function openInWords(Set $set): ?string
    {
        $slots = $this->openSlots($set);
        $parts = $slots->unique(fn (Slot $slot): int => $slot->part_id);

        return match (true) {
            $slots->isEmpty() => null,
            $slots->count() > 2 => "{$slots->count()} parts open",
            default => Slot::partsInWords($parts).' open',
        };
    }
}
