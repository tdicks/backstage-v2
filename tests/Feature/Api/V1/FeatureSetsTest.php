<?php

use App\Models\Jam;
use App\Models\Notice;
use App\Models\Set;
use App\Models\User;

/**
 * Feature sets (agreed 2026-12-21): the jam's host or an admin features a set. It shows first in
 * the jam's list of sets with a gold edge; the running order doesn't change.
 *
 * @return array{jam: Jam, set: Set, priya: User, hana: User}
 */
function featuredJam(): array
{
    $priya = User::factory()->create();
    $priya->person->update(['name' => 'Priya']);
    $hana = User::factory()->create();
    $hana->person->update(['name' => 'Hana']);
    $jam = Jam::factory()->create(['host_person_id' => $hana->person->id]);
    $set = Set::factory()->for($jam)->create(['owner_person_id' => $priya->person->id, 'name' => 'Soul corner', 'position' => 2]);

    return ['jam' => $jam, 'set' => $set, 'priya' => $priya, 'hana' => $hana];
}

it("lets the jam's host feature a set, tells its owner, and keeps its place in the running order", function (): void {
    ['jam' => $jam, 'set' => $set, 'priya' => $priya, 'hana' => $hana] = featuredJam();

    $this->actingAs($hana)->getJson(route('api.v1.jams.show', $jam))
        ->assertJsonPath('data.sets.0.is_featured', false)
        ->assertJsonPath('data.sets.0.abilities.feature', true);

    $this->actingAs($hana)->patchJson(route('api.v1.sets.update', $set), ['version' => 1, 'is_featured' => true])
        ->assertOk()
        ->assertJsonPath('data.is_featured', true);

    expect($set->fresh())->is_featured->toBeTrue()->position->toBe(2)
        ->and(Notice::query()->where('person_id', $priya->person->id)->sole()->text())->toBe('Hana (host) changed Soul corner: featured this set');
});

it('takes the notice back when featuring is undone', function (): void {
    ['set' => $set, 'priya' => $priya, 'hana' => $hana] = featuredJam();

    $this->actingAs($hana)->patchJson(route('api.v1.sets.update', $set), ['version' => 1, 'is_featured' => true])->assertOk();
    $this->actingAs($hana)->patchJson(route('api.v1.sets.update', $set), ['version' => 2, 'is_featured' => false])->assertOk();

    expect(Notice::query()->where('person_id', $priya->person->id)->count())->toBe(0);
});

it("doesn't let the set's runners or anyone else feature it, nor feature a planned set", function (): void {
    ['jam' => $jam, 'set' => $set, 'priya' => $priya] = featuredJam();

    $this->actingAs($priya)->getJson(route('api.v1.jams.show', $jam))->assertJsonPath('data.sets.0.abilities.feature', false);
    $this->actingAs($priya)->patchJson(route('api.v1.sets.update', $set), ['version' => 1, 'is_featured' => true])
        ->assertForbidden()
        ->assertJsonPath('message', "Only the jam's host can feature a set.");

    $planned = Set::factory()->planned()->create(['owner_person_id' => $priya->person->id]);
    $this->actingAs(User::factory()->admin()->create())->patchJson(route('api.v1.sets.update', $planned), ['version' => 1, 'is_featured' => true])
        ->assertForbidden();

    expect($set->fresh()->is_featured)->toBeFalse();
});

it('lets an admin feature a set, and names featured sets on the Jams list', function (): void {
    ['jam' => $jam, 'set' => $set] = featuredJam();
    Set::factory()->for($jam)->featured()->create(['name' => 'Big band night', 'position' => 1]);

    $this->actingAs(User::factory()->admin()->create())->patchJson(route('api.v1.sets.update', $set), ['version' => 1, 'is_featured' => true])->assertOk();

    $this->actingAs(User::factory()->create())->getJson(route('api.v1.jams.index'))
        ->assertJsonPath('data.0.featured_sets', ['Big band night', 'Soul corner']);
});

it("doesn't let the host feature a set once the jam has finished", function (): void {
    ['jam' => $jam, 'set' => $set, 'hana' => $hana] = featuredJam();
    $jam->update(['status' => 'finished']);

    $this->actingAs($hana)->patchJson(route('api.v1.sets.update', $set), ['version' => 1, 'is_featured' => true])
        ->assertForbidden()
        ->assertJsonPath('message', 'This jam has finished.');
});
