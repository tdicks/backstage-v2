<?php

namespace Database\Factories;

use App\Models\Display;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Display>
 */
class DisplayFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'name' => fake()->randomElement(['Stage laptop', 'Bar TV', 'Side screen']).' '.fake()->unique()->numberBetween(1, 999),
            'code' => Display::newCode(),
            'is_default' => false,
        ];
    }

    /** The display for any jam without its own. */
    public function forAnyJam(): static
    {
        return $this->state(fn (array $attributes): array => ['is_default' => true]);
    }
}
