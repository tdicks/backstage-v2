<?php

namespace Database\Factories;

use App\Models\Set;
use App\Models\SetSong;
use App\Models\Song;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<SetSong>
 */
class SetSongFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'set_id' => Set::factory(),
            'song_id' => Song::factory(),
            'position' => fake()->numberBetween(1, 10),
        ];
    }

    /** A song that was actually played. */
    public function played(): static
    {
        return $this->state(fn (array $attributes): array => ['played_at' => now()->subWeek()]);
    }
}
