<?php

namespace App\Models;

use App\Models\Concerns\HasVersion;
use App\Support\Notices;
use Database\Factories\SlotFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Facades\DB;

/**
 * One part on one set song, with whoever's name is down (or nobody). A person can hold several
 * parts on a song (sing and play guitar), but never the same part twice; a unique index enforces
 * that, and part conflicts rule out combinations like drums and lead vocals. Taking a free slot is a conditional update, so
 * two people tapping at once can't both win.
 */
#[Fillable(['position'])]
class Slot extends Model
{
    /** @use HasFactory<SlotFactory> */
    use HasFactory, HasVersion, SoftDeletes;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'position' => 'integer',
        ];
    }

    /** @return BelongsTo<SetSong, $this> */
    public function setSong(): BelongsTo
    {
        return $this->belongsTo(SetSong::class);
    }

    /** @return BelongsTo<Part, $this> */
    public function part(): BelongsTo
    {
        return $this->belongsTo(Part::class);
    }

    /** @return BelongsTo<Person, $this> */
    public function person(): BelongsTo
    {
        return $this->belongsTo(Person::class);
    }

    /**
     * Members asked to play this part who haven't answered yet. While there are any, the part is
     * held for them.
     *
     * @return HasMany<SlotAsk, $this>
     */
    public function asks(): HasMany
    {
        return $this->hasMany(SlotAsk::class)->oldest('id');
    }

    /**
     * Members asking for this part from whoever holds it. Only those made of the current holder
     * count; see `pendingSwapAsks()`.
     *
     * @return HasMany<SwapAsk, $this>
     */
    public function swapAsks(): HasMany
    {
        return $this->hasMany(SwapAsk::class)->oldest('id');
    }

    /**
     * Who said "I'm interested", first first.
     *
     * @return HasMany<SlotInterest, $this>
     */
    public function interests(): HasMany
    {
        return $this->hasMany(SlotInterest::class)->oldest('id');
    }

    /**
     * Asks for this part that are still open: made of the person on it now, on a set that hasn't
     * been played. Needs `swapAsks` and the set loaded.
     *
     * @return Collection<int, SwapAsk>
     */
    public function pendingSwapAsks(): Collection
    {
        if ($this->person_id === null || $this->setSong->set->isPlayed()) {
            return new Collection;
        }

        return $this->swapAsks->where('holder_person_id', $this->person_id)->values();
    }

    /** Drops every open ask for this part, e.g. when it changes hands. */
    public static function dropSwapAsks(int $slotId): void
    {
        SwapAsk::query()->where('slot_id', $slotId)->delete();
    }

    /**
     * The part just came free: asks for it go, and anyone interested in it hears. Call inside the
     * write's transaction; the phone notice is queued, so it goes with the write or not at all.
     */
    public static function freed(int $slotId): void
    {
        self::dropSwapAsks($slotId);
        SlotInterest::query()->where('slot_id', $slotId)->update(['came_free_at' => now()]);
        app(Notices::class)->cameFree($slotId);
    }

    /**
     * Loads what the sheet and the slot rules need: the part, whose name it is (with their answer
     * to "Are you going?" for this jam), and the song's other slots, set and jam.
     */
    public static function loadForSheet(Slot $slot): Slot
    {
        $slot->loadMissing(['part', 'asks.person', 'asks.askedBy', 'swapAsks.person', 'interests.person', 'setSong.set.jam', 'setSong.set.owner', 'setSong.set.collaborators', 'setSong.slots.part']);
        $jamId = $slot->setSong->set->jam_id;

        return $slot->load(['person.attendances' => fn ($query) => $query->where('jam_id', $jamId)]);
    }

    public function isFree(): bool
    {
        return $this->person_id === null;
    }

    /** Someone's been asked and the part is held for them. Needs `asks` loaded. */
    public function isHeld(): bool
    {
        return $this->asks->isNotEmpty();
    }

    /**
     * Why this person can't take this part on this song, in the sheet's words, or null. `$who` is
     * how the sentence starts: "You're" or "Jo's". Clashes don't count when `$swapping`, because
     * the clashing parts come off as they take this one. Needs the set song's slots and parts loaded.
     */
    public function partProblemFor(Person $person, string $who, bool $swapping = false): ?string
    {
        $theirParts = $this->setSong->slots->where('person_id', $person->id)->where('id', '!=', $this->id)->pluck('part');

        if ($theirParts->contains('id', $this->part_id)) {
            return "{$who} already down for {$this->part->name} on this song.";
        }

        if ($swapping) {
            return null;
        }

        $clash = $theirParts->first(fn (Part $part): bool => in_array($this->part_id, Part::conflictMap()[$part->id] ?? [], true));

        return $clash === null ? null : "{$who} on {$clash->name} for this song, which doesn't go with {$this->part->name}.";
    }

    /**
     * The person's other parts on this song that clash with this one: what they'd come off to take
     * it. Needs the set song's slots and parts loaded.
     *
     * @return Collection<int, Slot>
     */
    public function clashingSlotsFor(Person $person): Collection
    {
        $clashes = Part::conflictMap()[$this->part_id] ?? [];

        return $this->setSong->slots
            ->where('person_id', $person->id)
            ->where('id', '!=', $this->id)
            ->filter(fn (Slot $slot): bool => in_array($slot->part_id, $clashes, true))
            ->sortBy([['position', 'asc'], ['id', 'asc']])
            ->values();
    }

    /**
     * Takes the person off their parts on this song that clash with this one, as long as each is
     * still theirs, dropping any asks for them. Call inside the write's transaction. Returns the
     * slots they came off.
     *
     * @return Collection<int, Slot>
     */
    public function freeClashesFor(Person $person): Collection
    {
        return $this->clashingSlotsFor($person)
            ->filter(function (Slot $slot) use ($person): bool {
                $updated = Slot::query()->whereKey($slot->id)->where('person_id', $person->id)->update([
                    'person_id' => null,
                    'version' => DB::raw('version + 1'),
                    'updated_at' => now(),
                ]);

                if ($updated > 0) {
                    Slot::freed($slot->id);
                }

                return $updated > 0;
            })
            ->values();
    }

    /**
     * Part names, lower case, for the sheet's sentences: "lead guitar and keys".
     *
     * @param  iterable<int, Slot>  $slots
     */
    public static function partsInWords(iterable $slots): string
    {
        return collect($slots)->map(fn (Slot $slot): string => mb_strtolower($slot->part->name))->join(', ', ' and ');
    }
}
