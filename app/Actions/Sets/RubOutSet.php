<?php

namespace App\Actions\Sets;

use App\Models\Set;
use App\Models\User;
use Illuminate\Support\Facades\Gate;

/** Rubs a set off the sheet. Its songs and names stay with it, so Undo brings everything back. */
class RubOutSet
{
    public function handle(User $user, Set $set): void
    {
        Gate::forUser($user)->authorize('manage', $set->loadMissing(['jam', 'collaborators']));

        $set->delete();
    }

    public function undo(User $user, Set $set): Set
    {
        Gate::forUser($user)->authorize('manage', $set->loadMissing(['jam', 'collaborators']));

        $set->restore();

        return $set;
    }
}
