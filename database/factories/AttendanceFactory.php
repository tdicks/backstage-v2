<?php

namespace Database\Factories;

use App\Enums\AttendanceStatus;
use App\Models\Attendance;
use App\Models\Jam;
use App\Models\Person;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Attendance>
 */
class AttendanceFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'jam_id' => Jam::factory(),
            'person_id' => Person::factory(),
            'status' => AttendanceStatus::Coming,
        ];
    }

    public function checkedIn(): static
    {
        return $this->state(fn (array $attributes): array => [
            'status' => AttendanceStatus::Coming,
            'checked_in_at' => now(),
        ]);
    }

    public function notComing(): static
    {
        return $this->state(fn (array $attributes): array => ['status' => AttendanceStatus::NotComing]);
    }
}
