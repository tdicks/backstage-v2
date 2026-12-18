<?php

namespace Database\Factories;

use App\Enums\JamStatus;
use App\Models\Jam;
use App\Models\Venue;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Jam>
 */
class JamFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'name' => fake()->dayOfWeek().' jam',
            'starts_on' => fake()->dateTimeBetween('+1 day', '+2 months')->format('Y-m-d'),
            'status' => JamStatus::Upcoming,
            'is_taking_names' => true,
        ];
    }

    /** A jam with a start time and a saved venue, as admins add them now (v1 jams have neither). */
    public function atVenue(?Venue $venue = null): static
    {
        return $this->state(fn (array $attributes): array => [
            'start_time' => '20:00',
            'venue_id' => $venue ?? Venue::factory(),
        ]);
    }

    public function notTakingNames(): static
    {
        return $this->state(fn (array $attributes): array => ['is_taking_names' => false]);
    }

    /** The night itself: live and door views open, guests can use the sheet. */
    public function inSession(): static
    {
        return $this->state(fn (array $attributes): array => [
            'status' => JamStatus::InSession,
            'starts_on' => now()->toDateString(),
        ]);
    }

    public function finished(): static
    {
        return $this->state(fn (array $attributes): array => [
            'status' => JamStatus::Finished,
            'starts_on' => fake()->dateTimeBetween('-1 year', '-1 day')->format('Y-m-d'),
        ]);
    }
}
