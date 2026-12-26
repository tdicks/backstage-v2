<?php

namespace App\Models;

use App\Enums\JamStatus;
use Carbon\CarbonImmutable;
use Database\Factories\DisplayFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

/**
 * A screen by the stage (agreed 2026-12-26). It opens at its own address, with a hard-to-guess
 * code in place of signing in, and shows the jam pointed at it on the jam's day, or the logo.
 */
#[Fillable(['name'])]
class Display extends Model
{
    /** @use HasFactory<DisplayFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return [
            'is_default' => 'boolean',
        ];
    }

    /** @return HasMany<Venue, $this> */
    public function venues(): HasMany
    {
        return $this->hasMany(Venue::class);
    }

    /** @return HasMany<Jam, $this> */
    public function jams(): HasMany
    {
        return $this->hasMany(Jam::class);
    }

    /** A new code for the display's address: long enough that nobody guesses it. */
    public static function newCode(): string
    {
        return Str::random(32);
    }

    /** Where the laptop opens it. */
    public function address(): string
    {
        return url('/display/'.$this->code);
    }

    /**
     * Which display a new jam uses: its venue's, otherwise the one for any jam without its own,
     * otherwise none.
     */
    public static function forNewJam(?int $venueId): ?self
    {
        $venuesDisplay = $venueId === null ? null : Venue::query()->whereKey($venueId)->value('display_id');

        if ($venuesDisplay !== null) {
            return self::query()->find($venuesDisplay);
        }

        return self::query()->where('is_default', true)->first();
    }

    /**
     * The jam it shows today (the jam's day, in the jams' time zone), if any: two on one day, the one that's live wins, otherwise the one
     * starting next.
     */
    public function jamToday(): ?Jam
    {
        $today = CarbonImmutable::now((string) config('app.jam_timezone'))->toDateString();

        return $this->jams()
            ->whereDate('starts_on', $today)
            ->orderByRaw('case when status = ? then 0 else 1 end', [JamStatus::InSession->value])
            ->orderByRaw('start_time is null')
            ->orderBy('start_time')
            ->first();
    }
}
