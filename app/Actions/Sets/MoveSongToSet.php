<?php

namespace App\Actions\Sets;

use App\Models\Set;
use App\Models\SetSong;
use App\Models\User;
use App\Policies\SetPolicy;
use App\Support\Notices;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

/**
 * Moves a song from one set to the end of another, with its parts, the names on them and its note.
 * Back office only (agreed 2026-12-29): the app has no way to do this. Whoever runs either set is
 * told.
 */
class MoveSongToSet
{
    public function __construct(private Notices $notices) {}

    public function handle(User $user, SetSong $setSong, Set $to): SetSong
    {
        $from = $setSong->loadMissing(['set.jam', 'set.collaborators', 'song'])->set;
        Gate::forUser($user)->authorize('correct', $from);
        Gate::forUser($user)->authorize('correct', $to);

        if ($to->id === $from->id) {
            throw ValidationException::withMessages(['set_id' => "{$setSong->song->title} is already on {$to->name}."]);
        }

        if ($to->trashed()) {
            throw ValidationException::withMessages(['set_id' => "{$to->name} has been deleted. Bring {$to->name} back first."]);
        }

        DB::transaction(function () use ($setSong, $from, $to): void {
            $setSong->forceFill(['set_id' => $to->id, 'position' => (int) $to->setSongs()->max('position') + 1])->save();

            $from->setSongs()->orderBy('position')->orderBy('id')->pluck('id')
                ->each(fn (int $id, int $index) => SetSong::query()->whereKey($id)->update(['position' => $index + 1]));
        });

        $title = $setSong->song->title;
        $this->notices->setChanged($user, $from, "moved {$title} to {$to->name}", as: $this->as($user, $from));
        $this->notices->setChanged($user, $to, "moved {$title} here from {$from->name}", as: $this->as($user, $to));

        return $setSong->unsetRelation('set');
    }

    /** "admin" unless they run the set: a song arriving or leaving is told even on a planned set. */
    private function as(User $user, Set $set): ?string
    {
        return app(SetPolicy::class)->runs($user->person, $set->loadMissing(['jam', 'collaborators'])) ? null : 'admin';
    }
}
