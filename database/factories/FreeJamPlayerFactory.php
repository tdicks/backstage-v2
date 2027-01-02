<?php

namespace Database\Factories;

use App\Models\FreeJamPlayer;
use App\Models\Person;
use App\Models\Set;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<FreeJamPlayer>
 */
class FreeJamPlayerFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'set_id' => Set::factory()->freeJam(),
            'person_id' => Person::factory(),
            'name' => null,
            'position' => 1,
        ];
    }

    /** Someone the host wrote in, not in the app. */
    public function writtenIn(string $name = 'Dave'): static
    {
        return $this->state(['person_id' => null, 'name' => $name]);
    }
}
