<?php

namespace App\Actions\Jams;

use App\Enums\NoticeType;
use App\Models\Jam;
use App\Models\Set;
use App\Models\User;
use App\Support\Notices;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

/**
 * Brings back a deleted jam from the back office, with the sets deleted along with it (sets
 * rubbed out before then stay rubbed out). Unread "cancelled" notices are taken back.
 */
class RestoreJam
{
    public function __construct(private Notices $notices) {}

    public function handle(User $user, Jam $jam): Jam
    {
        Gate::forUser($user)->authorize('restore', $jam);

        $deletedAt = $jam->deleted_at;

        DB::transaction(function () use ($jam, $deletedAt): void {
            if ($deletedAt !== null) {
                Set::onlyTrashed()
                    ->where('jam_id', $jam->id)
                    ->whereBetween('deleted_at', [$deletedAt->copy()->subSeconds(5), $deletedAt->copy()->addSeconds(5)])
                    ->get()
                    ->each->restore();
            }

            $jam->restore();
        });

        $this->notices->retract(NoticeType::JamCancelled->value.':jam:'.$jam->id);

        return $jam;
    }
}
