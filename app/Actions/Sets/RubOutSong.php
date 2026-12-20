<?php

namespace App\Actions\Sets;

use App\Enums\NoticeType;
use App\Models\SetSong;
use App\Models\User;
use App\Support\Notices;
use Illuminate\Support\Facades\Gate;

/** Rubs a song off a set, names and all. Undo brings it back as it was. */
class RubOutSong
{
    public function __construct(private Notices $notices) {}

    public function handle(User $user, SetSong $setSong): void
    {
        Gate::forUser($user)->authorize('manage', $setSong->loadMissing(['set.jam', 'set.collaborators'])->set);

        $setSong->delete();
        $this->notices->rubbedOut(
            $setSong->slots()->get(),
            NoticeType::SongRubbedOut,
            NoticeType::SongRubbedOut->value.':set-song:'.$setSong->id,
            [...Notices::aboutSet($setSong->set), 'song' => $setSong->loadMissing('song')->song->title],
            $user->person,
        );
    }

    public function undo(User $user, SetSong $setSong): void
    {
        Gate::forUser($user)->authorize('restore', $setSong->loadMissing(['set.jam', 'set.collaborators'])->set);

        $setSong->restore();
        $this->notices->retract(NoticeType::SongRubbedOut->value.':set-song:'.$setSong->id);
    }
}
