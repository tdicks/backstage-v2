<?php

namespace App\Actions\Displays;

use App\Models\Display;
use App\Models\User;
use App\Models\Venue;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

/**
 * A display's name and which jams use it: the venues whose new jams pick it (a venue belongs to one
 * display, so picking it here takes it off another), and whether it's the display for any jam
 * without its own (only one can be). Jams already made keep the display they have.
 */
class UpdateDisplay
{
    /**
     * @param  array{name?: string, is_default?: bool, venue_ids?: list<int>}  $details
     */
    public function handle(User $user, Display $display, array $details): Display
    {
        Gate::forUser($user)->authorize('update', $display);

        DB::transaction(function () use ($display, $details): void {
            if (isset($details['name'])) {
                $display->forceFill(['name' => trim($details['name'])]);
            }

            if (isset($details['is_default'])) {
                if ($details['is_default']) {
                    Display::query()->whereKeyNot($display->id)->where('is_default', true)->update(['is_default' => false]);
                }

                $display->forceFill(['is_default' => $details['is_default']]);
            }

            $display->save();

            if (isset($details['venue_ids'])) {
                Venue::query()->where('display_id', $display->id)->whereNotIn('id', $details['venue_ids'])->update(['display_id' => null]);
                Venue::query()->whereIn('id', $details['venue_ids'])->update(['display_id' => $display->id]);
            }
        });

        return $display->refresh();
    }
}
