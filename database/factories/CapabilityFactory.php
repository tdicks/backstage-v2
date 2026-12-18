<?php

namespace Database\Factories;

use App\Models\Capability;
use App\Models\Part;
use App\Models\Person;
use App\Models\Song;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Capability>
 */
class CapabilityFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'person_id' => Person::factory(),
            'song_id' => Song::factory(),
            'part_id' => fn (): int => Part::query()->inRandomOrder()->value('id') ?? Part::factory()->create()->id,
        ];
    }

    /** For a part by its key, e.g. `forPart('bass')`. */
    public function forPart(string $key): static
    {
        return $this->state(fn (array $attributes): array => [
            'part_id' => Part::query()->where('key', $key)->valueOrFail('id'),
        ]);
    }
}
