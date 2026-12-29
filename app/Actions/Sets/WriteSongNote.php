<?php

namespace App\Actions\Sets;

use App\Models\SetSong;
use App\Models\User;
use App\Support\Notices;
use Illuminate\Support\Facades\Gate;

/** Writes, changes or rubs out a short note on a song in a set ("Capo 2", "Slow intro"). */
class WriteSongNote
{
    public function __construct(private Notices $notices) {}

    /** `$correcting`: an admin in the back office, at any time. */
    public function handle(User $user, SetSong $setSong, ?string $note, bool $correcting = false): void
    {
        $set = $setSong->loadMissing(['set.jam', 'set.collaborators', 'song'])->set;
        Gate::forUser($user)->authorize($correcting ? 'correct' : 'manage', $set);

        $note = $note === null || trim($note) === '' ? null : trim($note);

        if ($note === $setSong->notes) {
            return;
        }

        $setSong->update(['notes' => $note]);

        $this->notices->setChanged($user, $set, $note === null ? "removed the note on {$setSong->song->title}" : "wrote a note on {$setSong->song->title}");
    }
}
