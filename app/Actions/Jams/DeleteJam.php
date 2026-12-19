<?php

namespace App\Actions\Jams;

use App\Enums\NoticeType;
use App\Models\Jam;
use App\Models\User;
use App\Support\Notices;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

/** Deletes a jam and every set on it. Confirmed by typing the jam's name, as it can't be undone. */
class DeleteJam
{
    public function __construct(private Notices $notices) {}

    public function handle(User $user, Jam $jam): void
    {
        Gate::forUser($user)->authorize('delete', $jam);
        $toTell = $jam->starts_on->isBefore(today()) ? collect() : $this->notices->peopleAt($jam);

        DB::transaction(function () use ($jam): void {
            $jam->sets()->get()->each->delete();
            $jam->delete();
        });

        $this->notices->retract(NoticeType::JamAnnounced->value.':jam:'.$jam->id);

        foreach ($toTell as $person) {
            $this->notices->tell($person, NoticeType::JamCancelled, NoticeType::JamCancelled->value.':jam:'.$jam->id, ['jam' => $jam->name, 'jam_id' => null], $user->person);
        }
    }
}
