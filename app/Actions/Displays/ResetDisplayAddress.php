<?php

namespace App\Actions\Displays;

use App\Models\Display;
use App\Models\User;
use Illuminate\Support\Facades\Gate;

/** A new address for a display: the old one stops working at once. */
class ResetDisplayAddress
{
    public function handle(User $user, Display $display): Display
    {
        Gate::forUser($user)->authorize('update', $display);

        $display->forceFill(['code' => Display::newCode()])->save();

        return $display;
    }
}
