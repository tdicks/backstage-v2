<?php

namespace App\Actions\Songbook;

use App\Models\Song;
use App\Models\User;
use Illuminate\Auth\Access\AuthorizationException;

/**
 * Marks a song as a standard, or not. Admins only; the same action backs the back office (Songs)
 * and the app's songbook, where it comes with Undo.
 */
class MarkStandard
{
    public function handle(User $user, Song $song, bool $isStandard): Song
    {
        if (! $user->is_admin) {
            throw new AuthorizationException('Only admins choose the standards.');
        }

        $song->forceFill(['is_standard' => $isStandard])->save();

        return $song;
    }
}
