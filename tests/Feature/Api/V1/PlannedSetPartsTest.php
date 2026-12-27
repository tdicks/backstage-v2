<?php

use App\Models\Notice;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\SlotAsk;
use App\Models\Song;
use App\Models\User;

/**
 * Priya's planned set with Valerie on it: Jo on vocals, bass and drums free.
 *
 * @return array{set: Set, priya: User, jo: User, vocals: Slot, bass: Slot, drums: Slot}
 */
function plannedWithParts(): array
{
    $priya = User::factory()->create();
    $priya->person->update(['name' => 'Priya']);
    $jo = User::factory()->create();
    $jo->person->update(['name' => 'Jo']);
    $set = Set::factory()->planned()->create(['owner_person_id' => $priya->person->id, 'name' => 'Soul corner']);
    $setSong = SetSong::factory()->for($set)->for(Song::factory()->create(['title' => 'Valerie']))->create();

    return [
        'set' => $set,
        'priya' => $priya,
        'jo' => $jo,
        'vocals' => Slot::factory()->for($setSong)->forPart('vocals')->takenBy($jo->person)->create(['position' => 1]),
        'bass' => Slot::factory()->for($setSong)->forPart('bass')->free()->create(['position' => 2]),
        'drums' => Slot::factory()->for($setSong)->forPart('drums')->free()->create(['position' => 3]),
    ];
}

it('lets the people running a planned set put their own name on a free part', function (): void {
    ['priya' => $priya, 'bass' => $bass, 'set' => $set] = plannedWithParts();

    $this->actingAs($priya)->getJson(route('api.v1.sets.show', $set))->assertJsonPath('data.songs.0.slots.1.abilities.sign_up', true);
    $this->actingAs($priya)->postJson(route('api.v1.slots.sign-up', $bass), ['version' => $bass->version])->assertOk();

    expect($bass->fresh()->person_id)->toBe($priya->person->id);
});

it('lets someone on a part sign up for another, and tells the owner', function (): void {
    ['priya' => $priya, 'jo' => $jo, 'bass' => $bass] = plannedWithParts();

    $this->actingAs($jo)->postJson(route('api.v1.slots.sign-up', $bass), ['version' => $bass->version])->assertOk();

    expect($bass->fresh()->person_id)->toBe($jo->person->id)
        ->and(Notice::query()->where('person_id', $priya->person->id)->get()->map->text()->all())->toBe(['Jo signed up for bass on Valerie']);
});

it("won't let anyone else sign up before it's on a jam", function (): void {
    ['bass' => $bass] = plannedWithParts();

    $this->actingAs(User::factory()->create())->postJson(route('api.v1.slots.sign-up', $bass), ['version' => $bass->version])
        ->assertForbidden()
        ->assertJsonPath('message', "This set isn't scheduled yet.");
});

it('lets the people running it ask a member, who can then see it, answer and sign up', function (): void {
    ['set' => $set, 'priya' => $priya, 'bass' => $bass, 'drums' => $drums] = plannedWithParts();
    $sam = User::factory()->create();
    $sam->person->update(['name' => 'Sam']);

    $this->actingAs($sam)->getJson(route('api.v1.sets.show', $set))->assertNotFound();

    $this->actingAs($priya)->postJson(route('api.v1.slots.asks.store', $bass), ['person_id' => $sam->person->id])->assertOk();
    $ask = SlotAsk::query()->sole();

    $this->actingAs($sam)->getJson(route('api.v1.sets.show', $set))->assertOk();
    $this->actingAs($sam)->getJson(route('api.v1.sets.index', ['filter' => 'planned']))->assertJsonPath('data.0.id', $set->id);
    $this->actingAs($sam)->getJson(route('api.v1.home'))
        ->assertJsonPath('data.needs_you.0.set_id', $set->id)
        ->assertJsonPath('data.needs_you.0.jam_id', null);

    $this->actingAs($sam)->postJson(route('api.v1.slot-asks.accept', $ask))->assertOk();
    $this->actingAs($sam)->postJson(route('api.v1.slots.sign-up', $drums), ['version' => $drums->version])->assertOk();

    expect($bass->fresh()->person_id)->toBe($sam->person->id)
        ->and($drums->fresh()->person_id)->toBe($sam->person->id);
});

it('holds an asked part for the person asked', function (): void {
    ['priya' => $priya, 'jo' => $jo, 'bass' => $bass] = plannedWithParts();
    $this->actingAs($priya)->postJson(route('api.v1.slots.asks.store', $bass), ['person_id' => User::factory()->create()->person->id])->assertOk();

    $this->actingAs($jo)->postJson(route('api.v1.slots.sign-up', $bass), ['version' => $bass->fresh()->version])->assertForbidden();
});

it('links news about a planned set to its page', function (): void {
    ['priya' => $priya, 'jo' => $jo, 'bass' => $bass, 'set' => $set] = plannedWithParts();

    $this->actingAs($jo)->postJson(route('api.v1.slots.sign-up', $bass), ['version' => $bass->version])->assertOk();

    $this->actingAs($priya)->getJson(route('api.v1.home'))
        ->assertJsonPath('data.since.0.set_id', $set->id)
        ->assertJsonPath('data.since.0.jam_id', null);
});
