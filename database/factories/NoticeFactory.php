<?php

namespace Database\Factories;

use App\Enums\NoticeType;
use App\Models\Notice;
use App\Models\Person;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Notice>
 */
class NoticeFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'person_id' => Person::factory()->account(),
            'type' => NoticeType::TakenOff,
            'key' => 'part.taken-off:slot:'.fake()->unique()->randomNumber(6),
            'data' => ['actor' => 'Priya', 'part' => 'Keys', 'song' => 'Valerie', 'set' => "Priya's set", 'jam' => 'Friday jam', 'jam_id' => null],
        ];
    }

    public function read(): static
    {
        return $this->state(fn (array $attributes): array => ['read_at' => now()]);
    }
}
