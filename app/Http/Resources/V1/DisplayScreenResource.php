<?php

namespace App\Http\Resources\V1;

use App\Actions\Displays\DisplayLogo;
use App\Models\Display;
use App\Models\Jam;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Support\RunningOrder;
use chillerlan\QRCode\QRCode;
use chillerlan\QRCode\QROptions;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Collection;

/**
 * What a display by the stage shows (agreed 2026-12-26, mock-up
 * https://claude.ai/artifact/KHMYqMqL2wbwpBdNf1a4vH): the logo, or on the jam's day the jam with its
 * running order still to come, the people on each set and the parts still open. No times, and
 * nothing that needs a tap.
 *
 * @mixin Display
 */
class DisplayScreenResource extends JsonResource
{
    /**
     * @return array{logo_url: string|null, jam: array{id: int, name: string, venue: string|null, start_time: string|null, status: 'upcoming'|'in_session'|'finished', open_parts: int, sign_up_qr: string, sets: list<array{id: int, place: int, name: string, people: list<string>, open: string|null}>}|null}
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
     * @return array{id: int, name: string, venue: string|null, start_time: string|null, status: 'upcoming'|'in_session'|'finished', open_parts: int, sign_up_qr: string, sets: list<array{id: int, place: int, name: string, people: list<string>, open: string|null}>}
     */
    private function jam(Jam $jam): array
    {
        $jam->load(['venue', 'sets.owner', 'sets.collaborators', 'sets.setSongs.slots.person', 'sets.setSongs.slots.part']);
        $sets = RunningOrder::sets($jam)->filter(fn (Set $set): bool => RunningOrder::isStillToCome($set))->values();

        return [
            'id' => $jam->id,
            'name' => $jam->name,
            'venue' => $jam->venue?->name,
            'start_time' => $jam->startTimeForPeople(),
            'status' => $jam->status->value,
            'open_parts' => (int) $sets->sum(fn (Set $set): int => $this->openSlots($set)->count()),
            'sign_up_qr' => $this->qr(url("/jams/{$jam->id}")),
            'sets' => $sets->map(fn (Set $set, int $index): array => [
                'id' => $set->id,
                'place' => $index + 1,
                'name' => $set->name,
                'people' => $this->people($set),
                'open' => $this->openInWords($set),
            ])->all(),
        ];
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
