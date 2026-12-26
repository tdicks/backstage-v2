<?php

namespace App\Models;

use Database\Factories\VenueFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Where jams happen. Saved once with its address and picked again for every jam there, so fixing an
 * address fixes it everywhere.
 */
#[Fillable(['name', 'address', 'last_orders_at'])]
class Venue extends Model
{
    /** @use HasFactory<VenueFactory> */
    use HasFactory;

    /**
     * The display new jams here pick (agreed 2026-12-26).
     *
     * @return BelongsTo<Display, $this>
     */
    public function display(): BelongsTo
    {
        return $this->belongsTo(Display::class);
    }

    /** Last orders at the bar as people write it, e.g. "23:00". Null when the bar doesn't call them. */
    public function lastOrdersForPeople(): ?string
    {
        return $this->last_orders_at === null ? null : substr((string) $this->last_orders_at, 0, 5);
    }

    /** @return HasMany<Jam, $this> */
    public function jams(): HasMany
    {
        return $this->hasMany(Jam::class);
    }

    /**
     * A Google Maps search for the venue: no key needed, and it opens the Maps app on phones that
     * have it. Nothing is fetched from Google until someone taps it.
     */
    public function mapUrl(): string
    {
        $query = collect([$this->name, $this->address])->filter()->implode(', ');

        return 'https://www.google.com/maps/search/?'.http_build_query(['api' => 1, 'query' => $query], '', '&', PHP_QUERY_RFC3986);
    }
}
