<?php

namespace Database\Factories;

use App\Models\Part;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * The migration seeds the usual parts; prefer `Part::query()->where('key', 'bass')` in tests and
 * use this for extra ones.
 *
 * @extends Factory<Part>
 */
class PartFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $name = Str::ucfirst(fake()->unique()->word());

        return [
            'key' => Str::snake($name).'_'.fake()->unique()->numberBetween(1, 99999),
            'name' => $name,
            'position' => fake()->numberBetween(10, 99),
            'is_active' => true,
        ];
    }

    public function inactive(): static
    {
        return $this->state(fn (array $attributes): array => ['is_active' => false]);
    }
}
