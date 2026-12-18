<?php

namespace Database\Factories;

use App\Models\Part;
use App\Models\Person;
use App\Models\SetSong;
use App\Models\Slot;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * A free slot unless given someone with `takenBy()`.
 *
 * @extends Factory<Slot>
 */
class SlotFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'set_song_id' => SetSong::factory(),
            'part_id' => fn (): int => Part::query()->inRandomOrder()->value('id') ?? Part::factory()->create()->id,
            'person_id' => null,
            'position' => fake()->numberBetween(1, 6),
        ];
    }

    public function free(): static
    {
        return $this->state(fn (array $attributes): array => ['person_id' => null]);
    }

    public function takenBy(?Person $person = null): static
    {
        return $this->state(fn (array $attributes): array => ['person_id' => $person ?? Person::factory()]);
    }

    /** For a part by its key, e.g. `forPart('bass')`. */
    public function forPart(string $key): static
    {
        return $this->state(fn (array $attributes): array => [
            'part_id' => Part::query()->where('key', $key)->valueOrFail('id'),
        ]);
    }
}
