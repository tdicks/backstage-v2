<?php

use App\Models\Part;
use App\Models\User;

function standardPart(string $name): Part
{
    return Part::query()->where('name', $name)->sole();
}

it('replaces the parts you play, and they show in Me', function (): void {
    $sam = User::factory()->create();
    $bass = standardPart('Bass');
    $vocals = standardPart('Vocals');

    $this->actingAs($sam)->putJson(route('api.v1.me.parts.update'), ['part_ids' => [$bass->id, $vocals->id]])
        ->assertOk()
        ->assertJsonPath('data.parts.*.name', ['Vocals', 'Bass']);
    $this->actingAs($sam)->putJson(route('api.v1.me.parts.update'), ['part_ids' => [$bass->id]])
        ->assertJsonPath('data.parts.*.name', ['Bass']);
});

it('writes in something else, reusing a part already on the shared list', function (): void {
    $jo = User::factory()->create();
    $sam = User::factory()->create();

    $this->actingAs($jo)->postJson(route('api.v1.me.parts.store'), ['name' => '  harmonica '])
        ->assertOk()
        ->assertJsonPath('data.parts.*.name', ['Harmonica']);
    $this->actingAs($sam)->postJson(route('api.v1.me.parts.store'), ['name' => 'HARMONICA'])
        ->assertOk()
        ->assertJsonPath('data.parts.*.name', ['Harmonica']);

    $harmonica = Part::query()->where('name', 'Harmonica')->sole();
    expect($harmonica->is_standard)->toBeFalse()
        ->and($harmonica->added_by_person_id)->toBe($jo->person->id);
});

it('keeps your other parts when writing one in, and says what to fix', function (): void {
    $sam = User::factory()->create();
    $sam->person->parts()->attach(standardPart('Bass'));

    $this->actingAs($sam)->postJson(route('api.v1.me.parts.store'), ['name' => 'Sax'])
        ->assertJsonPath('data.parts.*.name', ['Bass', 'Sax']);
    $this->actingAs($sam)->postJson(route('api.v1.me.parts.store'), ['name' => ''])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['name' => 'Put what you play.']);
});

it('says how many people play each part', function (): void {
    foreach (User::factory()->count(2)->create() as $player) {
        $player->person->parts()->attach(standardPart('Drums'));
    }

    $drums = collect($this->actingAs(User::factory()->create())->getJson(route('api.v1.parts.index'))->json('data'))->firstWhere('name', 'Drums');

    expect($drums['players'])->toBe(2);
});
