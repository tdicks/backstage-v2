<?php

namespace Database\Factories;

use App\Models\Genre;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Genre>
 */
class GenreFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'name' => fake()->unique()->randomElement(['Rock', 'Pop', 'Metal', 'Soul & Funk', 'Blues', 'Jazz', 'Country', 'Reggae', 'Alternative', 'Dance', 'R&B', 'Rap/Hip Hop']),
        ];
    }
}
