<?php

namespace Database\Factories;

use App\Models\Venue;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Venue>
 */
class VenueFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'name' => 'The '.fake()->unique()->lastName().' Arms',
            'address' => fake()->streetAddress().', '.fake()->city(),
        ];
    }

    public function withoutAddress(): static
    {
        return $this->state(fn (array $attributes): array => ['address' => null]);
    }
}
