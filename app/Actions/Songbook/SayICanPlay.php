<?php

namespace App\Actions\Songbook;

use App\Actions\Sets\AddSong;
use App\Models\Song;
use App\Models\User;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Validation\ValidationException;

/**
 * "I can play this": the parts you can play on a song, from the parts listed on it (the default
 * parts when it has none of its own). A part you'd
 * already said you play that isn't listed any more can still be taken off. Undo sends back the
 * parts you had.
 */
class SayICanPlay
{
    /**
     * @param  list<int>  $partIds
     */
    public function handle(User $user, Song $song, array $partIds): void
    {
        $person = $user->person ?? throw new AuthorizationException('Only people with an account can say what they play.');

        $yours = $song->capabilities()->where('person_id', $person->id)->pluck('part_id')->all();
        $listed = AddSong::partsFor($song)->pluck('id')->all();

        if (array_diff($partIds, $listed, $yours) !== []) {
            throw ValidationException::withMessages(['part_ids' => 'You can only say you play the parts listed on this song.']);
        }

        $song->capabilities()->where('person_id', $person->id)->whereNotIn('part_id', $partIds)->delete();

        foreach ($partIds as $partId) {
            $song->capabilities()->firstOrCreate(['person_id' => $person->id, 'part_id' => $partId]);
        }
    }
}
