<?php

namespace App\Actions\Jams;

use App\Enums\JamStatus;
use App\Enums\NoticeType;
use App\Models\Display;
use App\Models\Jam;
use App\Models\User;
use App\Support\Notices;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Gate;

/**
 * Adds a jam once it has a date. The name starts as the weekday ("Friday jam") and the admin adding
 * it hosts until someone else is picked. It shows on its venue's display, or the one for any jam
 * without its own (agreed 2026-12-26). Members who've been to a jam (or joined) in the last six
 * months are told it's on the sheet.
 */
class AddJam
{
    public function __construct(private Notices $notices) {}

    /**
     * @param  array{starts_on: string, start_time?: string|null, end_time?: string|null, name?: string|null, venue_id?: int|null, description?: string|null}  $details
     */
    public function handle(User $user, array $details): Jam
    {
        Gate::forUser($user)->authorize('create', Jam::class);

        $startsOn = Carbon::parse($details['starts_on']);

        $jam = new Jam;
        $jam->forceFill([
            'name' => filled($details['name'] ?? null) ? $details['name'] : $startsOn->format('l').' jam',
            'starts_on' => $startsOn->toDateString(),
            'start_time' => $details['start_time'] ?? null,
            'end_time' => $details['end_time'] ?? null,
            'venue_id' => $details['venue_id'] ?? null,
            'display_id' => Display::forNewJam($details['venue_id'] ?? null)?->id,
            'description' => $details['description'] ?? null,
            'host_person_id' => $user->person->id,
            'status' => JamStatus::Upcoming,
            'is_taking_names' => true,
        ])->save();

        if ($startsOn->isToday() || $startsOn->isFuture()) {
            foreach ($this->notices->activeMembers() as $member) {
                $this->notices->tell($member, NoticeType::JamAnnounced, NoticeType::JamAnnounced->value.':jam:'.$jam->id, ['jam' => $jam->name, 'jam_id' => $jam->id], $user->person);
            }
        }

        return $jam;
    }
}
