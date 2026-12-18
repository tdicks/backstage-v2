<?php

namespace Database\Factories;

use App\Models\Person;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * A person is a guest unless given an account with `account()`.
 *
 * @extends Factory<Person>
 */
class PersonFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'name' => fake()->firstName(),
        ];
    }

    /** A guest: a name and no account. */
    public function guest(): static
    {
        return $this->state(fn (array $attributes): array => ['user_id' => null]);
    }

    /** A person with a login account of the same name. */
    public function account(): static
    {
        return $this->afterCreating(function (Person $person): void {
            if ($person->user_id === null) {
                $user = User::factory()->make(['name' => $person->name]);
                $user->save();
                $person->user()->associate($user)->save();
            }
        });
    }

    /** Someone who deleted their account. */
    public function anonymised(): static
    {
        return $this->state(fn (array $attributes): array => [
            'name' => Person::FORMER_MEMBER_NAME,
            'user_id' => null,
            'anonymised_at' => now(),
        ]);
    }
}
