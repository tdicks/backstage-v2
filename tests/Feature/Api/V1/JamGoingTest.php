<?php

use App\Models\Attendance;
use App\Models\Jam;
use App\Models\Part;
use App\Models\Person;
use App\Models\User;

describe("a jam's Who's going", function (): void {
    it('lists everyone going, you first then A–Z, with their parts and arrival times', function (): void {
        $user = User::factory()->create();
        $jam = Jam::factory()->create(['name' => 'Friday jam']);
        Attendance::factory()->for($jam)->for($user->person)->create(['arriving_at' => '21:00']);
        $drummer = Person::factory()->create(['name' => 'Zed']);
        $drummer->parts()->attach(Part::query()->where('key', 'drums')->sole());
        Attendance::factory()->for($jam)->for($drummer)->create(['arriving_at' => '20:30']);
        Attendance::factory()->for($jam)->for(Person::factory()->create(['name' => 'ann']))->create();
        Attendance::factory()->for($jam)->for(Person::factory()->create(['name' => 'Gone', 'anonymised_at' => now()]))->create();
        Attendance::factory()->for($jam)->notComing()->create();

        $this->actingAs($user)->getJson(route('api.v1.jams.going', $jam))
            ->assertOk()
            ->assertJsonPath('data.jam.name', 'Friday jam')
            ->assertJsonPath('data.people.*.person.kind', ['you', 'guest', 'guest'])
            ->assertJsonPath('data.people.1.person.name', 'ann')
            ->assertJsonPath('data.people.2.parts', ['Drums'])
            ->assertJsonPath('data.people.*.arriving_at', ['21:00', null, '20:30']);
    });

    it('needs a login', function (): void {
        $this->getJson(route('api.v1.jams.going', Jam::factory()->create()))->assertUnauthorized();
    });
});
