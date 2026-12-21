<?php

namespace App\Actions\Sets;

use App\Models\Part;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\Song;
use App\Models\User;
use App\Support\Notices;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

/** Writes a songbook song at the end of a set, with its usual parts as free slots. */
class AddSong
{
    public function __construct(private Notices $notices) {}

    /** The set's first song tells everyone a new set is up (see Notices::setsAdded). */
    public function handle(User $user, Set $set, Song $song, bool $correcting = false): SetSong
    {
        Gate::forUser($user)->authorize($correcting ? 'correct' : 'manage', $set->loadMissing(['jam', 'collaborators']));

        $setSong = DB::transaction(function () use ($set, $song): SetSong {
            $setSong = new SetSong;
            $setSong->forceFill([
                'set_id' => $set->id,
                'song_id' => $song->id,
                'position' => (int) $set->setSongs()->max('position') + 1,
            ])->save();

            self::partsFor($song)->values()->each(function (Part $part, int $index) use ($setSong): void {
                (new Slot)->forceFill(['set_song_id' => $setSong->id, 'part_id' => $part->id, 'position' => $index + 1])->save();
            });

            return $setSong;
        });

        $this->notices->setsAdded($set, $song, $set->setSongs()->count() === 1, $user->person);

        if (! $correcting) {
            $this->notices->setChanged($user, $set, "added {$song->title}");
        }

        return $setSong;
    }

    /** @return Collection<int, Part> */
    public static function partsFor(Song $song): Collection
    {
        $usual = $song->usualParts()->where('is_active', true)->get();

        return $usual->isNotEmpty() ? $usual : self::defaultParts();
    }

    /**
     * What a song starts with when the songbook has no usual parts for it: the parts admins mark
     * "Default for new songs" in the back office, or the standard parts if none are marked.
     *
     * @return Collection<int, Part>
     */
    public static function defaultParts(): Collection
    {
        $active = Part::query()->where('is_active', true)->orderBy('position')->orderBy('name');
        $defaults = (clone $active)->where('is_default', true)->get();

        return $defaults->isNotEmpty() ? $defaults : $active->where('is_standard', true)->get();
    }
}
