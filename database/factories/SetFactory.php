<?php

namespace Database\Factories;

use App\Models\Jam;
use App\Models\Person;
use App\Models\Set;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Set>
 */
class SetFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'jam_id' => Jam::factory(),
            'owner_person_id' => Person::factory()->account(),
            'name' => fake()->randomElement(['Early doors', 'Heavy hour', 'Closing set', 'Soul corner', 'Acoustic half hour']),
            'position' => fake()->numberBetween(1, 10),
            'is_taking_names' => true,
            'anyone_can_take' => true,
            'takes_song_asks' => true,
        ];
    }

    /** Planned in advance, not on a jam's sheet yet. */
    public function planned(): static
    {
        return $this->state(fn (array $attributes): array => ['jam_id' => null]);
    }

    public function featured(): static
    {
        return $this->state(fn (array $attributes): array => ['is_featured' => true]);
    }

    public function notTakingNames(): static
    {
        return $this->state(fn (array $attributes): array => ['is_taking_names' => false]);
    }

    /** People ask to join instead of putting their name straight down. */
    public function askToJoin(): static
    {
        return $this->state(fn (array $attributes): array => ['anyone_can_take' => false]);
    }

    /** A free jam (user decision 2027-01-02): a name and a length, no songs. */
    public function freeJam(int $minutes = 15): static
    {
        return $this->state(fn (array $attributes): array => ['name' => 'Free jam', 'free_jam_minutes' => $minutes, 'is_taking_names' => false, 'anyone_can_take' => false, 'takes_song_asks' => false]);
    }

    public function played(): static
    {
        return $this->state(fn (array $attributes): array => ['played_at' => now()]);
    }
}
