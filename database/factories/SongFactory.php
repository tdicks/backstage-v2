<?php

namespace Database\Factories;

use App\Models\Song;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<Song>
 */
class SongFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $title = Str::title(fake()->words(fake()->numberBetween(1, 4), true));
        $artist = fake()->name();

        return [
            'title' => $title,
            'artist' => $artist,
            'normalised_title' => Str::lower($title),
            'normalised_artist' => Str::lower($artist),
            'is_standard' => false,
        ];
    }

    /** A song flagged as a jam standard. */
    public function standard(): static
    {
        return $this->state(fn (array $attributes): array => ['is_standard' => true]);
    }
}
