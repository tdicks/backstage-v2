<?php

namespace App\Actions\Sets;

use App\Enums\NoticeType;
use App\Models\Part;
use App\Models\Person;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\User;
use App\Support\Notices;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Str;

/**
 * Adding parts to a song on a set and rubbing them out. A written-in part joins the shared list
 * at once; writing a name that already exists (ignoring case and spacing) reuses that part. Rubbing
 * out a part someone's on takes their name with it, and Undo puts both back.
 */
class Parts
{
    public function __construct(private Notices $notices) {}

    /** `$correcting`: an admin in the back office, at any time. */
    public function add(User $user, SetSong $setSong, Part $part, bool $correcting = false): Slot
    {
        Gate::forUser($user)->authorize($correcting ? 'correct' : 'manage', $setSong->loadMissing(['set.jam', 'set.collaborators'])->set);

        $slot = new Slot;
        $slot->forceFill([
            'set_song_id' => $setSong->id,
            'part_id' => $part->id,
            'position' => (int) $setSong->slots()->max('position') + 1,
        ])->save();

        if (! $correcting) {
            $this->notices->setChanged($user, $setSong->set, self::change('added', $slot->setRelation('part', $part)->setRelation('setSong', $setSong)));
        }

        return $slot;
    }

    /** Finds the part with this name, or writes it into the shared list. */
    public function writeIn(Person $person, string $name): Part
    {
        $name = Str::ucfirst((string) preg_replace('/\s+/', ' ', trim($name)));

        $existing = Part::query()->whereRaw('lower(name) = ?', [mb_strtolower($name)])->orderByDesc('is_active')->first();

        for ($hops = 0; $existing !== null && ! $existing->is_active && $existing->merged_into_part_id !== null && $hops < 5; $hops++) {
            $existing = Part::query()->find($existing->merged_into_part_id);
        }

        if ($existing !== null) {
            if (! $existing->is_active) {
                $existing->forceFill(['is_active' => true])->save();
            }

            return $existing;
        }

        $key = Str::snake(Str::ascii($name)) ?: 'part';
        $unique = $key;

        for ($suffix = 2; Part::query()->where('key', $unique)->exists(); $suffix++) {
            $unique = "{$key}_{$suffix}";
        }

        $part = new Part;
        $part->forceFill([
            'key' => $unique,
            'name' => $name,
            'position' => (int) Part::query()->max('position') + 1,
            'is_standard' => false,
            'is_active' => true,
            'added_by_person_id' => $person->id,
        ])->save();

        return $part;
    }

    public function rubOut(User $user, Slot $slot, bool $correcting = false): void
    {
        Gate::forUser($user)->authorize($correcting ? 'correct' : 'manage', $slot->loadMissing(['setSong.set.jam', 'setSong.set.collaborators'])->setSong->set);

        $slot->delete();
        $this->notices->takenOff($slot, $slot->loadMissing('person')->person, $user->person);

        if (! $correcting) {
            $this->notices->setChanged($user, $slot->setSong->set, self::change('rubbed out', $slot), self::change('added', $slot));
        }
    }

    public function undoRubOut(User $user, Slot $slot): void
    {
        Gate::forUser($user)->authorize('manage', $slot->loadMissing(['setSong.set.jam', 'setSong.set.collaborators'])->setSong->set);

        $slot->restore();

        if ($slot->person_id !== null) {
            $this->notices->retract(NoticeType::TakenOff->value.':slot:'.$slot->id.':'.$slot->person_id);
        }

        $this->notices->setChangeUndone($user, $slot->setSong->set, self::change('rubbed out', $slot));
    }

    /** "added bass to Valerie", for the owner's notice. */
    private static function change(string $what, Slot $slot): string
    {
        $slot->loadMissing(['part', 'setSong.song']);

        return $what.' '.mb_strtolower($slot->part->name).($what === 'added' ? ' to ' : ' on ').$slot->setSong->song->title;
    }
}
