<?php

namespace App\Models;

use App\Enums\JamStatus;
use Database\Factories\SlotInterestFactory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * "I'm interested" in a part (agreed 2026-12-21, refreshed 2027-01-01): a member saying they might
 * play it, for that song at that jam only. Everyone can see who's interested. Taking the part
 * clears it; until then nothing changes hands. `came_free_at`: when someone last came off it after
 * the interest, null if it was already free (Home says "is free" or "is still free"). `nudged_at` /
 * `nudged_again_at`: the 12:17 reminders.
 */
class SlotInterest extends Model
{
    /** @use HasFactory<SlotInterestFactory> */
    use HasFactory;

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'came_free_at' => 'datetime',
            'nudged_at' => 'datetime',
            'nudged_again_at' => 'datetime',
        ];
    }

    /**
     * Interest only lasts for that song at that jam: once the jam has finished, it goes (at the
     * jam's finish and in the 04:17 run).
     */
    public static function clearFinishedJams(): int
    {
        return self::query()
            ->whereHas('slot.setSong.set.jam', fn (Builder $jam) => $jam->where('status', JamStatus::Finished))
            ->delete();
    }

    /** A set taken off its jam takes the interest in its parts with it. */
    public static function clearSet(int $setId): void
    {
        self::query()->whereHas('slot.setSong', fn (Builder $setSong) => $setSong->where('set_id', $setId))->delete();
    }

    /** @return BelongsTo<Slot, $this> */
    public function slot(): BelongsTo
    {
        return $this->belongsTo(Slot::class);
    }

    /** @return BelongsTo<Person, $this> */
    public function person(): BelongsTo
    {
        return $this->belongsTo(Person::class);
    }
}
