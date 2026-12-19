<?php

namespace Database\Factories;

use App\Models\Person;
use App\Models\Slot;
use App\Models\SwapAsk;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * A member asking for a part someone holds. The slot needs a person; the holder defaults to them.
 *
 * @extends Factory<SwapAsk>
 */
class SwapAskFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'slot_id' => Slot::factory(),
            'person_id' => Person::factory()->account(),
            'holder_person_id' => fn (array $attributes): int => Slot::query()->findOrFail($attributes['slot_id'])->person_id,
        ];
    }

    public function withdrawn(): static
    {
        return $this->state(fn (array $attributes): array => ['deleted_at' => now()]);
    }
}
