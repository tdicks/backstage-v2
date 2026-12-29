<?php

use App\Models\Attendance;
use App\Models\Jam;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\User;

/** A member and a hidden test account, both going to a jam and on a set. */
function hiddenAccountJam(): array
{
    $jam = Jam::factory()->create();
    $member = User::factory()->create(['name' => 'Priya Shah']);
    $member->person->forceFill(['name' => 'Priya Shah'])->save();
    $tester = User::factory()->create(['name' => 'Test Tom']);
    $tester->person->forceFill(['name' => 'Test Tom', 'hidden_at' => now()])->save();
    Attendance::factory()->for($jam)->for($member->person)->create();
    Attendance::factory()->for($jam)->for($tester->person)->create();
    $set = Set::factory()->for($jam)->create(['owner_person_id' => $member->person->id]);
    Slot::factory()->for(SetSong::factory()->for($set))->forPart('drums')->create(['person_id' => $tester->person->id]);

    return [$jam, $set, $tester];
}

describe('a hidden test account', function (): void {
    it('is left out of People, the people picker and Search everything', function (): void {
        hiddenAccountJam();
        $viewer = User::factory()->create();

        $this->actingAs($viewer)->getJson(route('api.v1.people.directory'))->assertOk()->assertJsonMissing(['name' => 'Test Tom']);
        $this->actingAs($viewer)->getJson(route('api.v1.people.index', ['search' => 'Test']))->assertOk()->assertJsonCount(0, 'data');
        $this->actingAs($viewer)->getJson(route('api.v1.search', ['search' => 'Test Tom']))->assertOk()->assertJsonMissing(['name' => 'Test Tom']);
    });

    it('is left out of who’s going, and its count', function (): void {
        [$jam] = hiddenAccountJam();
        $viewer = User::factory()->create();

        $this->actingAs($viewer)->getJson(route('api.v1.jams.going', $jam))->assertOk()->assertJsonMissing(['name' => 'Test Tom']);
        $this->actingAs($viewer)->getJson(route('api.v1.jams.show', $jam))
            ->assertOk()
            ->assertJsonPath('data.going.count', 1)
            ->assertJsonPath('data.going.people.*.person.name', ['Priya Shah']);
    });

    it('is left out of who’s playing, but stays on the sheet', function (): void {
        [$jam, $set] = hiddenAccountJam();
        $viewer = User::factory()->create();

        $this->actingAs($viewer)->getJson(route('api.v1.sets.playing', $set))->assertOk()->assertJsonMissing(['name' => 'Test Tom']);
        $this->actingAs($viewer)->getJson(route('api.v1.jams.show', $jam))->assertOk()->assertJsonFragment(['name' => 'Test Tom']);
    });

    it('still shows to admins, who are told it’s hidden on its card', function (): void {
        [$jam, , $tester] = hiddenAccountJam();
        $admin = User::factory()->admin()->create();
        $member = User::factory()->create();

        $this->actingAs($admin)->getJson(route('api.v1.jams.show', $jam))->assertJsonPath('data.going.count', 2);
        $this->actingAs($admin)->getJson(route('api.v1.people.directory'))->assertJsonFragment(['name' => 'Test Tom', 'is_hidden' => true]);
        $this->actingAs($admin)->getJson(route('api.v1.people.show', $tester->person))->assertJsonPath('data.is_hidden', true);
        $this->actingAs($member)->getJson(route('api.v1.people.show', $tester->person))->assertJsonPath('data.is_hidden', false);
    });
});
