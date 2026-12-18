<?php

namespace Database\Factories;

use App\Models\Part;
use App\Models\Person;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * The migration seeds the standard parts; prefer `Part::query()->where('key', 'bass')` in tests.
 * This makes a written-in part unless given `standard()`.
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
            'is_standard' => false,
            'is_active' => true,
        ];
    }

    public function standard(): static
    {
        return $this->state(fn (array $attributes): array => ['is_standard' => true]);
    }

    /** Written in by a set owner. */
    public function writtenInBy(?Person $person = null): static
    {
        return $this->state(fn (array $attributes): array => [
            'is_standard' => false,
            'added_by_person_id' => $person ?? Person::factory()->account(),
        ]);
    }

    public function inactive(): static
    {
        return $this->state(fn (array $attributes): array => ['is_active' => false]);
    }
}
