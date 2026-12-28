<?php

namespace App\Http\Resources\V1;

use App\Actions\Displays\DisplayLogo;
use App\Enums\AttendanceStatus;
use App\Enums\JamStatus;
use App\Models\Display;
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
 * the song on now (or the set up next) and Can you jump on?. No times, and nothing that needs a tap.
 *
 * @mixin Display
 */
class DisplayScreenResource extends JsonResource
{
    /**
     * @return array{logo_url: string|null, jam: array{id: int, name: string, venue: string|null, start_time: string|null, day_word: 'tonight'|'today', status: 'upcoming'|'in_session'|'finished', open_parts: int, sign_up_qr: string, last_orders: array{time: string, at: string}|null, stage: array{kind: 'song'|'free_jam'|'next', label: string, title: string, artist: string|null, crew: list<array{part: string, name: string|null}>, people: list<string>, progress: string|null}|null, sets: list<array{id: int, place: int, name: string, people: list<string>, open: string|null}>, jump_on: list<array{parts: string, song: string, set: string, when: 'this set'|'next'|null}>}|null}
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
     * @return array{id: int, name: string, venue: string|null, start_time: string|null, day_word: 'tonight'|'today', status: 'upcoming'|'in_session'|'finished', open_parts: int, sign_up_qr: string, last_orders: array{time: string, at: string}|null, stage: array{kind: 'song'|'free_jam'|'next', label: string, title: string, artist: string|null, crew: list<array{part: string, name: string|null}>, people: list<string>, progress: string|null}|null, sets: list<array{id: int, place: int, name: string, people: list<string>, open: string|null}>, jump_on: list<array{parts: string, song: string, set: string, when: 'this set'|'next'|null}>}
     */
    private function jam(Jam $jam): array
    {
        $jam->load(['venue', 'attendances', 'sets.owner', 'sets.collaborators', 'sets.setSongs.song', 'sets.setSongs.slots.person', 'sets.setSongs.slots.part']);
        $toCome = RunningOrder::sets($jam)->filter(fn (Set $set): bool => RunningOrder::isStillToCome($set))->values();
        $isLive = $jam->status === JamStatus::InSession;
        $onStage = $isLive ? RunningOrder::onStage($jam) : null;
        $now = $isLive ? RunningOrder::now($jam) : null;
        $freeJam = $isLive && $onStage === null && $jam->free_jam_started_at !== null;

        // While it's live, the band at the top is the set on stage, or the set up next; the list
        // below is what follows it (agreed 2026-12-26).
        $queue = $toCome->reject(fn (Set $set): bool => $set->id === $onStage?->id)->values();
        $upNext = $isLive && $now === null && ! $freeJam ? $queue->first() : null;
        $queue = $upNext === null ? $queue : $queue->slice(1)->values();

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
            'stage' => ! $isLive ? null : $this->stage($jam, $onStage, $now, $freeJam, $upNext),
            'sets' => $queue->map(fn (Set $set, int $index): array => [
                'id' => $set->id,
                'place' => $index + 1,
                'name' => $set->name,
                'people' => $this->people($set),
                'open' => $this->openInWords($set),
            ])->all(),
            'jump_on' => $isLive ? $this->jumpOn($jam, $onStage, $now, $upNext ?? $queue->first(), $toCome) : [],
        ];
    }

    /**
     * The band at the top while the jam is live: the song on now and who's playing it, a free jam,
     * or the set up next with its people.
     *
     * @return array{kind: 'song'|'free_jam'|'next', label: string, title: string, artist: string|null, crew: list<array{part: string, name: string|null}>, people: list<string>, progress: string|null}|null
     */
    private function stage(Jam $jam, ?Set $onStage, ?SetSong $now, bool $freeJam, ?Set $upNext): ?array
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

        if ($freeJam) {
            return ['kind' => 'free_jam', 'label' => 'On now', 'title' => $jam->free_jam_name ?: 'Free jam', 'artist' => null, 'crew' => [], 'people' => [], 'progress' => null];
        }

        if ($upNext === null) {
            return null;
        }

        return [
            'kind' => 'next',
            'label' => 'Next on stage',
            'title' => $upNext->name,
            'artist' => null,
            'crew' => [],
            'people' => $this->people($upNext),
            'progress' => $onStage !== null ? "{$onStage->name} done" : null,
        ];
    }

    /**
     * Can you jump on? (agreed 2026-12-26): songs still to come missing one or two parts, singles
     * first, then in the order they'll play; up to four. Someone who said they're not coming counts
     * as missing; someone not checked in yet doesn't. Parts and songs only, no names.
     *
     * @param  Collection<int, Set>  $toCome
     * @return list<array{parts: string, song: string, set: string, when: 'this set'|'next'|null}>
     */
    private function jumpOn(Jam $jam, ?Set $onStage, ?SetSong $now, ?Set $next, Collection $toCome): array
    {
        $notComing = $jam->attendances->where('status', AttendanceStatus::NotComing)->pluck('person_id')->all();
        $order = 0;

        return $toCome
            ->filter(fn (Set $set): bool => $set->is_taking_names)
            ->flatMap(function (Set $set) use ($onStage, $now, $next, $notComing, &$order): array {
                $songs = $set->setSongs->values();
                $from = $set->id === $onStage?->id && $now !== null ? $songs->search(fn (SetSong $setSong): bool => $setSong->id === $now->id) + 1 : 0;

                return $songs->slice($from)
                    ->filter(fn (SetSong $setSong): bool => $setSong->isAvailable())
                    ->map(function (SetSong $setSong) use ($set, $onStage, $next, $notComing, &$order): array {
                        $missing = $setSong->slots->filter(fn (Slot $slot): bool => $slot->isFree() || in_array($slot->person_id, $notComing, true))->values();

                        return [
                            'missing' => $missing,
                            'order' => $order++,
                            'song' => $setSong->song->title,
                            'set' => $set->name,
                            'when' => match (true) {
                                $set->id === $onStage?->id => 'this set',
                                $set->id === $next?->id => 'next',
                                default => null,
                            },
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
