<?php

namespace App\Actions\Sets;

use App\Models\Set;
use App\Models\SetSong;
use App\Models\User;
use App\Support\Notices;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

/**
 * Puts a set's songs in a new order, given every song once. Songs already played or skipped keep
 * their place. Undoing sends the earlier order back, and takes the change off the owner's notice.
 */
class ReorderSongs
{
    public const string CHANGE = 'reordered the songs';

    public function __construct(private Notices $notices) {}

    /**
     * @param  list<int>  $setSongIds
     */
    public function handle(User $user, Set $set, array $setSongIds, bool $undoing = false): void
    {
        $set->loadMissing(['jam', 'collaborators']);
        Gate::forUser($user)->authorize('manage', $set);

        $changed = DB::transaction(function () use ($set, $setSongIds): bool {
            $songs = $set->setSongs()->lockForUpdate()->orderBy('id')->get()->sortBy('position')->values();
            $current = $songs->pluck('id')->all();

            if (count($setSongIds) !== count($current) || array_diff($current, $setSongIds) !== []) {
                throw ValidationException::withMessages(['set_song_ids' => 'The songs on this set have changed. Have another look.']);
            }

            foreach ($songs as $index => $setSong) {
                if (($setSong->played_at !== null || $setSong->skipped_at !== null) && $setSongIds[$index] !== $setSong->id) {
                    throw ValidationException::withMessages(['set_song_ids' => 'Songs already played stay where they are.']);
                }
            }

            if ($setSongIds === $current) {
                return false;
            }

            foreach ($setSongIds as $index => $id) {
                SetSong::query()->whereKey($id)->update(['position' => $index + 1]);
            }

            return true;
        });

        if (! $changed) {
            return;
        }

        if ($undoing) {
            $this->notices->setChangeUndone($user, $set, self::CHANGE);

            return;
        }

        $this->notices->setChanged($user, $set, self::CHANGE);
    }
}
