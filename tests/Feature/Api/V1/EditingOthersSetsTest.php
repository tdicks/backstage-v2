<?php

use App\Models\Jam;
use App\Models\Notice;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\Song;
use App\Models\User;

/**
 * Priya's set at a jam Hana hosts, with Valerie on it and a free bass part.
 *
 * @return array{set: Set, slot: Slot, priya: User, hana: User, jam: Jam}
 */
function hostedSet(?Jam $jam = null): array
{
    $priya = User::factory()->create();
    $priya->person->update(['name' => 'Priya']);
    $hana = User::factory()->create();
    $hana->person->update(['name' => 'Hana']);
    $jam ??= Jam::factory()->create(['host_person_id' => $hana->person->id]);
    $set = Set::factory()->for($jam)->create(['owner_person_id' => $priya->person->id, 'name' => 'Pop set']);
    $setSong = SetSong::factory()->for($set)->for(Song::factory()->create(['title' => 'Valerie']))->create();
    $slot = Slot::factory()->for($setSong)->forPart('bass')->free()->create();

    return ['set' => $set, 'slot' => $slot, 'priya' => $priya, 'hana' => $hana, 'jam' => $jam];
}

/** @return list<string> */
function ownerTold(User $owner): array
{
    return Notice::query()->where('person_id', $owner->person->id)->unread()->oldest('id')->get()->map->text()->all();
}

it("lets the jam's host and admins do everything the owner can on someone else's set", function (): void {
    ['set' => $set, 'hana' => $hana] = hostedSet();
    $everything = ['manage' => true, 'rename' => true, 'manage_helpers' => true, 'hand_over' => true, 'leave' => false, 'tick_off' => true, 'ask_to_play' => true, 'reset_played' => false, 'put_on_jam' => false, 'take_off_jam' => true, 'feature' => true, 'aim' => true, 'look_for_performers' => false];

    $this->actingAs($hana)->getJson(route('api.v1.jams.show', $set->jam_id))
        ->assertJsonPath('data.sets.0.edit_as', 'host')
        ->assertJsonPath('data.sets.0.abilities', [...$everything, 'tick_off' => false])
        ->assertJsonPath('data.sets.0.songs.0.slots.0.abilities.take_name_off', false);

    $this->actingAs(User::factory()->admin()->create())->getJson(route('api.v1.jams.show', $set->jam_id))
        ->assertJsonPath('data.sets.0.edit_as', 'admin')
        ->assertJsonPath('data.sets.0.abilities.manage', true);

    $this->actingAs(User::factory()->create())->getJson(route('api.v1.jams.show', $set->jam_id))
        ->assertJsonPath('data.sets.0.edit_as', null)
        ->assertJsonPath('data.sets.0.abilities.manage', false);
});

it("doesn't call it editing someone else's set when you run it, or once the jam has finished", function (): void {
    ['set' => $set, 'priya' => $priya] = hostedSet();
    $admin = User::factory()->admin()->create();

    $this->actingAs($priya)->getJson(route('api.v1.jams.show', $set->jam_id))->assertJsonPath('data.sets.0.edit_as', null);

    $set->collaborators()->attach($admin->person->id);
    $this->actingAs($admin)->getJson(route('api.v1.jams.show', $set->jam_id))->assertJsonPath('data.sets.0.edit_as', null);

    ['set' => $finished, 'hana' => $hana] = hostedSet(Jam::factory()->finished()->create());
    $finished->jam->forceFill(['host_person_id' => $hana->person->id])->save();

    $this->actingAs($hana)->getJson(route('api.v1.jams.show', $finished->jam_id))
        ->assertJsonPath('data.sets.0.edit_as', null)
        ->assertJsonPath('data.sets.0.abilities.manage', false);
});

it('tells the owner what the host changed, in one notice, and never the host', function (): void {
    ['set' => $set, 'slot' => $slot, 'priya' => $priya, 'hana' => $hana] = hostedSet();
    $jo = User::factory()->create();
    $jo->person->update(['name' => 'Jo']);

    $this->actingAs($hana)->patchJson(route('api.v1.sets.update', $set), ['version' => 1, 'name' => 'Funk set'])->assertOk();
    $this->actingAs($hana)->postJson(route('api.v1.set-songs.store', $set), ['song_id' => Song::factory()->create(['title' => 'Umbrella'])->id])->assertOk();
    $this->actingAs($hana)->postJson(route('api.v1.slots.put-on', $slot), ['version' => 1, 'person_id' => $jo->person->id])->assertOk();
    $this->actingAs($hana)->postJson(route('api.v1.sets.helpers.store', $set), ['person_id' => $jo->person->id])->assertOk();

    expect(ownerTold($priya))->toBe(['Hana (host) changed Funk set: renamed this set from Pop set, added Umbrella and 2 more'])
        ->and(Notice::query()->first()->data['changes'])->toBe([
            'renamed this set from Pop set',
            'added Umbrella',
            'put Jo on bass on Valerie',
            'added Jo as a collaborator',
        ])
        ->and(ownerTold($hana))->toBe([]);
});

it('takes a change back out of the notice when it is undone', function (): void {
    ['set' => $set, 'slot' => $slot, 'priya' => $priya] = hostedSet();
    $admin = User::factory()->admin()->create();
    $admin->person->update(['name' => 'Sam']);
    $jo = Person::factory()->account()->create(['name' => 'Jo']);

    $this->actingAs($admin)->postJson(route('api.v1.slots.put-on', $slot), ['version' => 1, 'person_id' => $jo->id])->assertOk();
    $this->actingAs($admin)->deleteJson(route('api.v1.set-songs.destroy', $slot->setSong))->assertSuccessful();

    expect(ownerTold($priya))->toBe(['Sam (admin) changed Pop set: put Jo on bass on Valerie and deleted Valerie']);

    $this->actingAs($admin)->postJson(route('api.v1.set-songs.restore', $slot->setSong))->assertSuccessful();
    $this->actingAs($admin)->postJson(route('api.v1.slots.take-name-off', $slot), ['version' => $slot->fresh()->version])->assertOk();

    expect(ownerTold($priya))->toBe([]);
});

it("doesn't tell the owner about their own helpers' changes", function (): void {
    ['set' => $set, 'priya' => $priya] = hostedSet();
    $helper = User::factory()->create();
    $set->collaborators()->attach($helper->person->id);

    $this->actingAs($helper)->postJson(route('api.v1.set-songs.store', $set), ['song_id' => Song::factory()->create()->id])->assertOk();

    expect(Notice::query()->where('person_id', $priya->person->id)->where('type', 'set.changed')->exists())->toBeFalse();
});

it("lets an admin edit a planned set they're on, telling its owner, while planned sets they aren't on stay private (agreed 2026-12-26)", function (): void {
    $priya = User::factory()->create();
    $priya->person->update(['name' => 'Priya']);
    $set = Set::factory()->planned()->create(['owner_person_id' => $priya->person->id, 'name' => 'Alter Bridge']);
    $setSong = SetSong::factory()->for($set)->for(Song::factory()->create(['title' => 'Blackbird']))->create();
    $admin = User::factory()->admin()->create();
    $admin->person->update(['name' => 'Tom']);
    Slot::factory()->for($setSong)->forPart('drums')->create(['person_id' => $admin->person->id]);
    $bass = Slot::factory()->for($setSong)->forPart('bass')->free()->create();

    $this->actingAs($admin)->getJson(route('api.v1.sets.show', $set))
        ->assertOk()
        ->assertJsonPath('data.edit_as', 'admin')
        ->assertJsonPath('data.abilities.manage', true)
        ->assertJsonPath('data.abilities.rename', true);
    $this->actingAs($admin)->deleteJson(route('api.v1.slots.destroy', $bass))->assertSuccessful();
    expect(ownerTold($priya))->toHaveCount(1);

    // A planned set the admin isn't on is still theirs alone.
    $other = Set::factory()->planned()->create();
    $this->actingAs($admin)->getJson(route('api.v1.sets.show', $other))->assertNotFound();
    $this->actingAs($admin)->patchJson(route('api.v1.sets.update', $other), ['name' => 'Mine now', 'version' => $other->version])->assertForbidden();
});
