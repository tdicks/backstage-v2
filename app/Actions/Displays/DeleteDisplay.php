<?php

namespace App\Actions\Displays;

use App\Models\Display;
use App\Models\User;
use Illuminate\Support\Facades\Gate;

/** Deletes a display: its jams and venues are left without one, and its address stops working. */
class DeleteDisplay
{
    public function handle(User $user, Display $display): void
    {
        Gate::forUser($user)->authorize('delete', $display);

        $display->delete();
    }
}
