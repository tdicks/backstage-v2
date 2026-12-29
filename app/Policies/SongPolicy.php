<?php

namespace App\Policies;

use App\Models\Song;
use App\Models\User;
use Illuminate\Auth\Access\Response;

/** Who looks after a songbook song. */
class SongPolicy
{
    /** Fixing the title and artist, and choosing the usual parts: whoever added the song, and admins. */
    public function edit(User $user, Song $song): Response
    {
        return $user->is_admin || ($song->added_by_person_id !== null && $song->added_by_person_id === $user->person?->id)
            ? Response::allow()
            : Response::deny('Only the person who added this song and admins can change this song.');
    }

    public function markStandard(User $user, Song $song): Response
    {
        return $user->is_admin ? Response::allow() : Response::deny('Only admins choose the standards.');
    }

    /** Deleting a song from the songbook: admins, in the back office. */
    public function delete(User $user, Song $song): Response
    {
        return $user->is_admin ? Response::allow() : Response::deny('Only admins delete songs from the songbook.');
    }

    /** Anyone with an account, for a song that isn't a standard and that they haven't suggested already. */
    public function suggestStandard(User $user, Song $song): Response
    {
        if ($song->is_standard) {
            return Response::deny('This song is already a standard.');
        }

        if ($user->person === null) {
            return Response::deny('Only people with an account can suggest standards.');
        }

        return $song->standardSuggestions()->open()->where('person_id', $user->person->id)->exists()
            ? Response::deny("You've suggested this already.")
            : Response::allow();
    }
}
