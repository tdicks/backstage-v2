<?php

namespace App\Actions\Jams;

use App\Enums\NoticeType;
use App\Exceptions\StaleVersion;
use App\Http\Resources\V1\JamSheetResource;
use App\Models\Jam;
use App\Models\User;
use App\Support\Notices;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

/**
 * Changes a jam's details in place: one line at a time, saved as the admin leaves it. The write
 * only lands on the version the admin saw, so two admins editing at once can't overwrite each other.
 */
class UpdateJam
{
    public function __construct(private Notices $notices) {}

    /**
     * @param  array{name?: string, starts_on?: string, start_time?: string|null, end_time?: string|null, venue_id?: int|null, display_id?: int|null, host_person_id?: int|null, description?: string|null, is_taking_names?: bool}  $changes
     */
    public function handle(User $user, Jam $jam, int $version, array $changes): Jam
    {
        Gate::forUser($user)->authorize('update', $jam);
        $previousDate = $jam->starts_on->toDateString();

        $updated = Jam::query()
            ->whereKey($jam->id)
            ->where('version', $version)
            ->update([
                ...$changes,
                'version' => DB::raw('version + 1'),
                'updated_at' => now(),
            ]);

        $jam = Jam::loadForSheet($jam->fresh() ?? $jam, $user->person);

        if ($updated === 0) {
            throw new StaleVersion(new JamSheetResource($jam), 'Someone else changed this jam. Have another look.');
        }

        if (isset($changes['starts_on']) && $previousDate !== $jam->starts_on->toDateString()) {
            foreach ($this->notices->peopleAt($jam) as $person) {
                $this->notices->tell($person, NoticeType::JamMoved, NoticeType::JamMoved->value.':jam:'.$jam->id, ['jam' => $jam->name, 'jam_id' => $jam->id, 'date' => $jam->starts_on->format('D j M')], $user->person);
            }
        }

        return $jam;
    }
}
