<?php

namespace App\Actions\Songbook;

use App\Models\Song;
use App\Models\User;
use Illuminate\Support\Facades\Gate;

/**
 * Marks a song as a standard, or not. Admins only, in the back office (Songs). Organisers choose
 * standards from how often songs are played; there are no suggestions (removed 2026-12-29).
 */
class MarkStandard
{
    public function handle(User $user, Song $song, bool $isStandard): Song
    {
        Gate::forUser($user)->authorize('markStandard', $song);

        $song->forceFill(['is_standard' => $isStandard])->save();

        return $song;
    }
}
