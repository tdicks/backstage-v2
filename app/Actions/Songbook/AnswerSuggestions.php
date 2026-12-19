<?php

namespace App\Actions\Songbook;

use App\Models\Song;
use App\Models\StandardSuggestion;
use App\Models\User;
use Illuminate\Support\Facades\Gate;

/**
 * An admin's "Not now" on a suggested standard answers every open suggestion for the song without
 * telling anyone. Undo reopens the ones it just answered.
 */
class AnswerSuggestions
{
    public function notNow(User $user, Song $song): void
    {
        Gate::forUser($user)->authorize('markStandard', $song);

        $song->standardSuggestions()->open()->update(['outcome' => StandardSuggestion::NotNow, 'answered_at' => now()]);
    }

    public function reopen(User $user, Song $song): void
    {
        Gate::forUser($user)->authorize('markStandard', $song);

        $song->standardSuggestions()
            ->where('outcome', StandardSuggestion::NotNow)
            ->where('answered_at', '>=', now()->subMinutes(10))
            ->update(['outcome' => null, 'answered_at' => null]);
    }
}
