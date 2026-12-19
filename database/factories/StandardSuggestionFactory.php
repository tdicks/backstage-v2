<?php

namespace Database\Factories;

use App\Models\Person;
use App\Models\Song;
use App\Models\StandardSuggestion;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<StandardSuggestion>
 */
class StandardSuggestionFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'song_id' => Song::factory(),
            'person_id' => Person::factory(),
        ];
    }

    /** Backstage's own suggestion, after the song was played at this many jams. */
    public function byBackstage(int $jams = 3): static
    {
        return $this->state(fn (array $attributes): array => ['person_id' => null, 'jam_count' => $jams]);
    }
}
