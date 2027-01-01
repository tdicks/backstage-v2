<?php

namespace App\Actions\Sheet;

use App\Enums\JamStatus;
use App\Models\SlotInterest;
use App\Support\Notices;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Builder;

/**
 * The 12:17 reminder for a part you said you might play that's still free (agreed 2026-12-21,
 * user decision 2026-12-31): nothing until 2 weeks before the jam; the first once the part has
 * stayed free for a day since you said so; a second 3 days before if it's still free and you're
 * still interested; nothing after that. Only on jams, on songs and sets still to play that take names.
 */
class NudgeInterested
{
    public const START_DAYS_BEFORE = 14;

    public const AGAIN_DAYS_BEFORE = 3;

    public function __construct(private Notices $notices) {}

    /** Sends today's reminders; how many went. */
    public function handle(): int
    {
        $today = today((string) config('app.jam_timezone'));
        $dayAgo = now()->subDay();
        $sent = 0;

        $due = SlotInterest::query()
            ->whereHas('slot', fn (Builder $slot) => $slot
                ->whereNull('person_id')
                ->where('updated_at', '<=', $dayAgo)
                ->whereHas('setSong', fn (Builder $setSong) => $setSong
                    ->whereNull('played_at')
                    ->whereNull('skipped_at')
                    ->whereHas('set', fn (Builder $set) => $set
                        ->where('is_taking_names', true)
                        ->whereNull('played_at')
                        ->whereHas('jam', fn (Builder $jam) => $jam
                            ->where('status', '!=', JamStatus::Finished)
                            ->where('is_taking_names', true)
                            ->whereDate('starts_on', '>=', $today->toDateString())
                            ->whereDate('starts_on', '<=', $today->copy()->addDays(self::START_DAYS_BEFORE)->toDateString())))))
            ->where('created_at', '<=', $dayAgo)
            ->whereNull('nudged_again_at')
            ->with(['person.user', 'slot.part', 'slot.setSong.song', 'slot.setSong.set.jam'])
            ->get();

        foreach ($due as $interest) {
            if (! $this->isDue($interest, $today)) {
                continue;
            }

            $interest->forceFill([$interest->nudged_at === null ? 'nudged_at' : 'nudged_again_at' => now()])->save();
            $this->notices->stillFree($interest);
            $sent++;
        }

        return $sent;
    }

    /** The first reminder any day in the fortnight; the second from 3 days before, on a later day than the first. */
    private function isDue(SlotInterest $interest, CarbonInterface $today): bool
    {
        if ($interest->nudged_at === null) {
            return true;
        }

        $jamDay = $interest->slot->setSong->set->jam->starts_on;

        return $jamDay->lte($today->copy()->addDays(self::AGAIN_DAYS_BEFORE)) && $interest->nudged_at->lt($today);
    }
}
