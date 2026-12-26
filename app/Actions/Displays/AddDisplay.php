<?php

namespace App\Actions\Displays;

use App\Models\Display;
use App\Models\User;
use Illuminate\Support\Facades\Gate;

/** Adds a display with a fresh address, then sets which jams use it (see UpdateDisplay). */
class AddDisplay
{
    public function __construct(private UpdateDisplay $updateDisplay) {}

    /**
     * @param  array{name: string, is_default?: bool, venue_ids?: list<int>}  $details
     */
    public function handle(User $user, array $details): Display
    {
        Gate::forUser($user)->authorize('create', Display::class);

        $display = new Display;
        $display->forceFill(['name' => trim($details['name']), 'code' => Display::newCode()])->save();

        return $this->updateDisplay->handle($user, $display, $details);
    }
}
