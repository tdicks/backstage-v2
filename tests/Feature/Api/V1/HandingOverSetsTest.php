<?php

use App\Models\Jam;
use App\Models\Notice;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\Song;
use App\Models\User;

/** @return list<string> */
function handOverNotices(User|Person $who): array
{
    $person = $who instanceof User ? $who->person : $who;

    return Notice::query()->where('person_id', $person->id)->unread()->oldest('id')->get()->map->text()->all();
}

function named(string $name, bool $isAdmin = false): User
{
    $user = $isAdmin ? User::factory()->admin()->create() : User::factory()->create();
    $user->person->update(['name' => $name]);

    return $user;
}

it('hands a set to someone else, keeping the old owner on as a collaborator and everyone on their parts', function (): void {
    $sam = named('Sam');
    $jo = named('Jo');
    $set = Set::factory()->create(['owner_person_id' => $sam->person->id, 'name' => 'Soul corner']);
    $set->collaborators()->attach($jo->person->id);
    $slot = Slot::factory()->for(SetSong::factory()->for($set)->for(Song::factory()))->forPart('bass')->create(['person_id' => $sam->person->id]);

    $this->actingAs($sam)->putJson(route('api.v1.sets.owner.update', $set), ['person_id' => $jo->person->id])
        ->assertOk()
        ->assertJsonPath('data.owner.id', $jo->person->id)
        ->assertJsonPath('data.helpers.0.id', $sam->person->id)
        ->assertJsonCount(1, 'data.helpers')
        ->assertJsonPath('data.abilities.hand_over', false)
        ->assertJsonPath('data.abilities.rename', false)
        ->assertJsonPath('data.abilities.manage', true);

    expect($set->fresh()->owner_person_id)->toBe($jo->person->id)
        ->and($slot->fresh()->person_id)->toBe($sam->person->id)
        ->and(handOverNotices($jo))->toBe(['Sam handed Soul corner to you'])
        ->and(handOverNotices($sam))->toBe([]);
});

it('hands it back on Undo, taking the notice back, and drops someone who was never a collaborator', function (): void {
    $sam = named('Sam');
    $priya = named('Priya');
    $set = Set::factory()->create(['owner_person_id' => $sam->person->id, 'name' => 'Soul corner']);

    $this->actingAs($sam)->putJson(route('api.v1.sets.owner.update', $set), ['person_id' => $priya->person->id])->assertOk();
    expect(handOverNotices($priya))->toBe(['Sam handed Soul corner to you']);

    $this->actingAs($sam)->putJson(route('api.v1.sets.owner.update', $set), ['person_id' => $sam->person->id, 'undo' => true, 'previous_owner_stays' => false])
        ->assertOk()
        ->assertJsonPath('data.owner.id', $sam->person->id)
        ->assertJsonPath('data.helpers', []);

    expect(handOverNotices($priya))->toBe([]);
});

it("lets the jam's host or an admin hand a set over, telling both the old and new owner", function (): void {
    $hana = named('Hana');
    $sam = named('Sam');
    $jo = named('Jo');
    $set = Set::factory()->for(Jam::factory()->create(['host_person_id' => $hana->person->id]))->create(['owner_person_id' => $sam->person->id, 'name' => 'Soul corner']);

    $this->actingAs($hana)->putJson(route('api.v1.sets.owner.update', $set), ['person_id' => $jo->person->id])->assertOk();

    expect(handOverNotices($sam))->toBe(['Hana (host) changed Soul corner: handed this set to Jo'])
        ->and(handOverNotices($jo))->toBe(['Hana handed Soul corner to you'])
        ->and(handOverNotices($hana))->toBe([]);

    $this->actingAs($hana)->putJson(route('api.v1.sets.owner.update', $set), ['person_id' => $sam->person->id, 'undo' => true, 'previous_owner_stays' => false])->assertOk();

    expect(handOverNotices($sam))->toBe([])
        ->and(handOverNotices($jo))->toBe([]);
});

it("doesn't let collaborators or anyone else hand a set over, nor hand it to a guest", function (): void {
    $sam = named('Sam');
    $jo = named('Jo');
    $set = Set::factory()->create(['owner_person_id' => $sam->person->id]);
    $set->collaborators()->attach($jo->person->id);

    $this->actingAs($jo)->putJson(route('api.v1.sets.owner.update', $set), ['person_id' => $jo->person->id])->assertForbidden();
    $this->actingAs(named('Lee'))->putJson(route('api.v1.sets.owner.update', $set), ['person_id' => $jo->person->id])->assertForbidden();
    $this->actingAs($sam)->putJson(route('api.v1.sets.owner.update', $set), ['person_id' => Person::factory()->create()->id])->assertUnprocessable();

    expect($set->fresh()->owner_person_id)->toBe($sam->person->id);
});

it("doesn't hand over a set on a finished jam", function (): void {
    $sam = named('Sam');
    $set = Set::factory()->for(Jam::factory()->finished())->create(['owner_person_id' => $sam->person->id]);

    $this->actingAs($sam)->putJson(route('api.v1.sets.owner.update', $set), ['person_id' => named('Jo')->person->id])->assertForbidden();
});

it("doesn't let the old owner take a set back once the ten minutes for Undo have gone", function (): void {
    $sam = named('Sam');
    $jo = named('Jo');
    $set = Set::factory()->create(['owner_person_id' => $sam->person->id]);

    $this->actingAs($sam)->putJson(route('api.v1.sets.owner.update', $set), ['person_id' => $jo->person->id])->assertOk();
    $this->travel(11)->minutes();

    $this->actingAs($sam)->putJson(route('api.v1.sets.owner.update', $set), ['person_id' => $sam->person->id, 'undo' => true])->assertForbidden();
    $this->actingAs($sam)->putJson(route('api.v1.sets.owner.update', $set), ['person_id' => $sam->person->id])->assertForbidden();
});
