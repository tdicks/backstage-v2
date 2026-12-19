<?php

namespace Database\Factories;

use App\Models\Person;
use App\Models\Slot;
use App\Models\SlotAsk;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * A member asked to play a free part, asked by the set's owner.
 *
 * @extends Factory<SlotAsk>
 */
class SlotAskFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'slot_id' => Slot::factory(),
            'person_id' => Person::factory()->account(),
            'asked_by_person_id' => fn (array $attributes): int => Slot::query()->findOrFail($attributes['slot_id'])->setSong()->firstOrFail()->set()->firstOrFail()->owner_person_id,
        ];
    }

    public function withdrawn(): static
    {
        return $this->state(fn (array $attributes): array => ['deleted_at' => now()]);
    }
}
