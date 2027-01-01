<?php

namespace App\Http\Resources\V1;

use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Gate;

/**
 * A set on the Sets page: what it's about, whether it's taking names, when it is (`planned` has no jam yet), whether you run it, help with it,
 * play in it or have nothing to do with it (`none`), its place in
 * tonight's running order, and per song the parts still free and the parts you're on. `notes` are
 * the same notes to press, in the sheet's order: yours (`can_press` to take your name off) and the free ones you could sign up for.
 *
 * @mixin Set
 */
class MySetResource extends JsonResource
{
    /**
     * @return array{id: int, name: string, description: string|null, is_featured: bool, is_taking_names: bool, when: 'tonight'|'coming_up'|'looking'|'planned'|'past', is_looking_for_performers: bool, created_at: string, role: 'runs'|'helps'|'plays'|'none', jam: array{id: int, name: string, starts_on: string, day_word: 'tonight'|'today'}|null, place: array{state: 'on_now'|'to_come'|'played'|'skipped', place: int|null}|null, run_by: string|null, helpers: list<string>, song_count: int, played_count: int, songs: list<array{id: int, title: string, artist: string, part_count: int, free_parts: list<string>, your_parts: list<string>, notes: list<array{slot_id: int, version: int, part: string, short_part: string|null, is_yours: bool, can_press: bool, interested: list<PersonResource>, show_interest: bool}>}>}
     */
    public function toArray(Request $request): array
    {
        $personId = $request->user()?->person?->id;
        $role = match (true) {
            $this->owner_person_id === $personId => 'runs',
            $this->collaborators->contains('id', $personId) => 'helps',
            $personId !== null && $this->setSongs->contains(fn (SetSong $setSong): bool => $setSong->slots->contains('person_id', $personId)) => 'plays',
            default => 'none',
        };
        $place = $this->my_sets_place;
        $gate = Gate::forUser($request->user());

        return [
            'id' => $this->id,
            'name' => $this->name,
            'description' => $this->description,
            'is_featured' => $this->is_featured,
            // Names go down only while both the set and its jam take them; a planned set has no jam yet.
            'is_taking_names' => $this->is_taking_names && $this->jam?->is_taking_names === true,
            'when' => match ($this->my_sets_when) {
                'tonight' => 'tonight',
                'coming_up' => 'coming_up',
                'looking' => 'looking',
                'planned' => 'planned',
                default => 'past',
            },
            'is_looking_for_performers' => $this->jam_id === null && $this->is_looking_for_performers,
            'created_at' => $this->created_at->toIso8601String(),
            'role' => $role,
            'jam' => $this->jam === null ? null : ['id' => $this->jam->id, 'name' => $this->jam->name, 'starts_on' => $this->jam->starts_on->toDateString(), 'day_word' => $this->jam->dayWord()],
            'place' => $place === null ? null : [
                'state' => match ($place['state']) {
                    'on_now' => 'on_now',
                    'played' => 'played',
                    'skipped' => 'skipped',
                    default => 'to_come',
                },
                // The host and admins only: the order can change until the host starts a set (user decision 2027-01-01).
                'place' => $place['place'] === null || $this->jam === null || ! $gate->allows('aim', $this->jam) ? null : (int) $place['place'],
            ],
            'run_by' => $role === 'runs' ? null : $this->owner?->displayName(),
            'helpers' => $this->collaborators->reject(fn (Person $helper): bool => $helper->id === $personId)->map(fn (Person $helper): string => $helper->displayName())->values()->all(),
            'song_count' => $this->setSongs->count(),
            'played_count' => $this->setSongs->whereNotNull('played_at')->count(),
            'songs' => $this->setSongs->map(fn (SetSong $setSong): array => [
                'id' => $setSong->id,
                'title' => $setSong->song->title,
                // Search shows matching songs with their artist (agreed 2026-12-24).
                'artist' => $setSong->song->artist,
                'part_count' => $setSong->slots->count(),
                'free_parts' => $setSong->slots
                    ->filter(fn (Slot $slot): bool => $slot->person_id === null && $slot->asks->isEmpty())
                    ->map(fn (Slot $slot): string => $slot->part->name)
                    ->values()
                    ->all(),
                'your_parts' => $setSong->slots
                    ->filter(fn (Slot $slot): bool => $personId !== null && $slot->person_id === $personId)
                    ->map(fn (Slot $slot): string => $slot->part->name)
                    ->values()
                    ->all(),
                // The Sets card's notes do what they do on the set's page (agreed 2026-12-30).
                'notes' => $setSong->slots
                    ->filter(fn (Slot $slot): bool => ($personId !== null && $slot->person_id === $personId) || ($slot->person_id === null && $slot->asks->isEmpty() && $gate->allows('signUp', $slot)))
                    ->map(fn (Slot $slot): array => [
                        'slot_id' => $slot->id,
                        'version' => $slot->version,
                        'part' => $slot->part->name,
                        'short_part' => $slot->part->short_name,
                        'is_yours' => $slot->person_id !== null,
                        'can_press' => $slot->person_id === null || $gate->allows('takeNameOff', $slot),
                        /** @var list<PersonResource> Who's interested; a free note's tray shows them (user decision 2027-01-01). */
                        'interested' => PersonResource::collection($slot->interests->pluck('person'))->resolve(),
                        'show_interest' => $slot->person_id === null && $gate->allows('showInterest', $slot),
                    ])
                    ->values()
                    ->all(),
            ])->values()->all(),
        ];
    }
}
