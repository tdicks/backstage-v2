<?php

namespace App\Actions\Songbook;

use App\Models\Song;
use App\Models\User;
use Illuminate\Support\Facades\Gate;

/** "Suggest as a standard" for anyone with an account, and taking it back (also its Undo). */
class SuggestStandard
{
    public function handle(User $user, Song $song): void
    {
        Gate::forUser($user)->authorize('suggestStandard', $song);

        $song->standardSuggestions()->firstOrCreate(['person_id' => $user->person->id, 'answered_at' => null]);
    }

    public function takeBack(User $user, Song $song): void
    {
        $song->standardSuggestions()->open()->where('person_id', $user->person?->id)->delete();
    }
}
