<?php

namespace App\Actions\Sets;

use App\Models\SetSong;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

/** Moves a song one place up or down its set. */
class MoveSong
{
    public function handle(User $user, SetSong $setSong, string $direction): void
    {
        $set = $setSong->loadMissing(['set.jam', 'set.collaborators'])->set;
        Gate::forUser($user)->authorize('manage', $set);

        DB::transaction(function () use ($set, $setSong, $direction): void {
            $ids = $set->setSongs()->orderBy('id')->get()->sortBy('position')->pluck('id')->values()->all();
            $from = array_search($setSong->id, $ids, true);
            $to = $direction === 'up' ? $from - 1 : $from + 1;

            if ($from === false || ! isset($ids[$to])) {
                return;
            }

            [$ids[$from], $ids[$to]] = [$ids[$to], $ids[$from]];

            foreach ($ids as $index => $id) {
                SetSong::query()->whereKey($id)->update(['position' => $index + 1]);
            }
        });
    }
}
