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
    /** What a song starts with when the songbook has no usual parts for it. */
    public const array DEFAULT_PARTS = ['vocals', 'lead_guitar', 'bass', 'drums'];

    public function __construct(private Notices $notices) {}

    /** The set's first song tells everyone a new set is up (see Notices::setsAdded). */
    public function handle(User $user, Set $set, Song $song): SetSong
    {
        Gate::forUser($user)->authorize('manage', $set->loadMissing(['jam', 'collaborators']));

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

        return $setSong;
    }

    /** @return Collection<int, Part> */
    public static function partsFor(Song $song): Collection
    {
        $usual = $song->usualParts()->where('is_active', true)->get();

        return $usual->isNotEmpty() ? $usual : self::defaultParts();
    }

    /** @return Collection<int, Part> */
    public static function defaultParts(): Collection
    {
        return Part::query()
            ->whereIn('key', self::DEFAULT_PARTS)
            ->get()
            ->sortBy(fn (Part $part): int|false => array_search($part->key, self::DEFAULT_PARTS, true))
            ->values();
    }
}
