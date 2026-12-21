<?php

namespace App\Actions\Sets;

use App\Enums\NoticeType;
use App\Models\Set;
use App\Models\Slot;
use App\Models\User;
use App\Support\Notices;
use Illuminate\Support\Facades\Gate;

/** Rubs a set off the sheet. Its songs and names stay with it, so Undo brings everything back. */
class RubOutSet
{
    public function __construct(private Notices $notices) {}

    /** `$correcting`: an admin in the back office, at any time. */
    public function handle(User $user, Set $set, bool $correcting = false): void
    {
        Gate::forUser($user)->authorize($correcting ? 'correct' : 'manage', $set->loadMissing(['jam', 'collaborators']));

        $set->delete();
        $this->notices->setGone($set);
        $this->notices->rubbedOut(
            Slot::query()->whereHas('setSong', fn ($query) => $query->where('set_id', $set->id))->get(),
            NoticeType::SetRubbedOut,
            NoticeType::SetRubbedOut->value.':set:'.$set->id,
            Notices::aboutSet($set),
            $user->person,
        );

        if (! $correcting) {
            $this->notices->setChanged($user, $set, 'deleted this set');
        }
    }

    public function undo(User $user, Set $set): Set
    {
        Gate::forUser($user)->authorize('restore', $set->loadMissing(['jam', 'collaborators']));

        $set->restore();
        $this->notices->retract(NoticeType::SetRubbedOut->value.':set:'.$set->id);
        $this->notices->setChangeUndone($user, $set, 'deleted this set');

        return $set;
    }
}
