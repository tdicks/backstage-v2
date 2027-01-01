<?php

namespace Database\Factories;

use App\Models\Person;
use App\Models\Slot;
use App\Models\SlotInterest;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * A member interested in a part.
 *
 * @extends Factory<SlotInterest>
 */
class SlotInterestFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'slot_id' => Slot::factory(),
            'person_id' => Person::factory()->account(),
        ];
    }
}
