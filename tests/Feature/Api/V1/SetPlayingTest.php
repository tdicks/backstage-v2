<?php

use App\Models\Jam;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\User;

describe("a set's Who's playing", function (): void {
    it('lists whoever runs the set first, then you, then A–Z, with their parts and songs', function (): void {
        $user = User::factory()->create();
        $runner = Person::factory()->create(['name' => 'Sofie Wren']);
        $set = Set::factory()->for(Jam::factory())->create(['name' => 'Pop punk', 'owner_person_id' => $runner->id]);
        $helper = Person::factory()->create(['name' => 'Zed']);
        $set->collaborators()->attach($helper);
        $ana = Person::factory()->create(['name' => 'Ana']);
        $gone = Person::factory()->create(['name' => 'Gone', 'anonymised_at' => now()]);
        foreach ([1, 2] as $position) {
            $song = SetSong::factory()->for($set)->create(['position' => $position]);
            Slot::factory()->for($song)->forPart('drums')->create(['person_id' => $ana->id]);
            Slot::factory()->for($song)->forPart('vocals')->create(['person_id' => $position === 1 ? $user->person->id : $gone->id]);
        }

        $this->actingAs($user)->getJson(route('api.v1.sets.playing', $set))
            ->assertOk()
            ->assertJsonPath('data.set.name', 'Pop punk')
            ->assertJsonPath('data.songs_count', 2)
            ->assertJsonPath('data.people.*.person.name', ['Sofie Wren', $user->person->name, 'Ana', 'Zed'])
            ->assertJsonPath('data.people.*.role', ['runs', null, null, 'collaborator'])
            ->assertJsonPath('data.people.2.parts', [['part' => 'Drums', 'songs' => 2]])
            ->assertJsonPath('data.people.1.parts', [['part' => 'Vocals', 'songs' => 1]]);
    });

    it("isn't there for a planned set you're not on", function (): void {
        $set = Set::factory()->create(['jam_id' => null]);

        $this->actingAs(User::factory()->create())->getJson(route('api.v1.sets.playing', $set))->assertNotFound();
    });
});
