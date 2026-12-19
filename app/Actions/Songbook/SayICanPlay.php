<?php

namespace App\Actions\Songbook;

use App\Models\Song;
use App\Models\User;
use Illuminate\Auth\Access\AuthorizationException;

/** "I can play this": the parts you can play on a song. Undo sends back the parts you had. */
class SayICanPlay
{
    /**
     * @param  list<int>  $partIds
     */
    public function handle(User $user, Song $song, array $partIds): void
    {
        $person = $user->person ?? throw new AuthorizationException('Only people with an account can say what they play.');

        $song->capabilities()->where('person_id', $person->id)->whereNotIn('part_id', $partIds)->delete();

        foreach ($partIds as $partId) {
            $song->capabilities()->firstOrCreate(['person_id' => $person->id, 'part_id' => $partId]);
        }
    }
}
