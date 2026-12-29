<?php

namespace App\Http\Resources\V1;

use App\Enums\JamStatus;
use App\Models\Attendance;
use App\Models\Part;
use App\Models\Person;
use App\Models\Set;
use App\Policies\JamPolicy;
use App\Support\PeopleSets;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A person's card (agreed 2026-12-26, mock-up https://claude.ai/artifact/KHCwie6bJ2bzaBzBHnXFWX):
 * their photo, what they play, a few words, the sets they're on that are coming up, and how many
 * sets they've been on.
 *
 * @mixin Person
 */
class PersonCardResource extends JsonResource
{
    /**
     * @return array{id: int, name: string, is_you: bool, is_guest: bool, photo_url: string|null, bio: string|null, parts: list<string>, sets: list<array{id: int, name: string, jam: string, starts_on: string, role: 'runs'|'helps'|'plays', parts: list<array{part: string, songs: int}>}>, sets_played: int, tonight: array{jam: string, since: string, written_in_by: string|null}|null}
     */
    public function toArray(Request $request): array
    {
        $sets = new PeopleSets;

        return [
            'id' => $this->id,
            'name' => $this->name,
            'is_you' => $this->id === $request->user()->person->id,
            'is_guest' => $this->isGuest(),
            // A test account hidden from lists: only admins get true, so they can tell (agreed 2026-12-28).
            'is_hidden' => $this->isHidden() && (bool) $request->user()?->is_admin,
            'photo_url' => $this->photoUrl(),
            'bio' => $this->bio,
            'parts' => $this->parts->map(fn (Part $part): string => $part->name)->values()->all(),
            'sets' => $sets->comingUp($this->resource)->map(fn (Set $set): array => [
                'id' => $set->id,
                'name' => $set->name,
                'jam' => $set->jam->name,
                'starts_on' => $set->jam->starts_on->toDateString(),
                'role' => $sets->role($set, $this->resource),
                'parts' => $sets->parts($set, $this->resource),
            ])->values()->all(),
            'sets_played' => $sets->playedCount($this->resource),
            'tonight' => $this->tonight($request),
        ];
    }

    /**
     * Here at a jam on now, and who wrote them in, for the host and admins of that jam (agreed
     * 2026-12-27, mock-up https://claude.ai/artifact/A5Dqc3XdBumvL53hK9pYGd).
     *
     * @return array{jam: string, since: string, written_in_by: string|null}|null
     */
    private function tonight(Request $request): ?array
    {
        $policy = app(JamPolicy::class);
        $attendance = Attendance::query()
            ->with(['jam', 'writtenInBy'])
            ->where('person_id', $this->id)
            ->whereNotNull('checked_in_at')
            ->whereHas('jam', fn ($jams) => $jams->where('status', JamStatus::InSession))
            ->latest('checked_in_at')
            ->get()
            ->first(fn (Attendance $attendance): bool => $policy->hosts($request->user(), $attendance->jam));

        if ($attendance === null || $attendance->checked_in_at === null) {
            return null;
        }

        return [
            'jam' => $attendance->jam->name,
            'since' => $attendance->checked_in_at->timezone((string) config('app.jam_timezone'))->format('H:i'),
            'written_in_by' => $attendance->writtenInBy?->name,
        ];
    }
}
