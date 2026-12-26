<?php

use App\Models\Jam;
use App\Models\Part;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\Song;
use App\Models\User;
use App\Models\Venue;

it('finds songs, people, sets and jams, best group first (agreed 2026-12-26)', function (): void {
    $sam = User::factory()->create();
    $val = User::factory()->create();
    $val->person->update(['name' => 'Val Okafor']);
    $val->person->parts()->attach(Part::query()->whereIn('key', ['vocals', 'keys'])->pluck('id'));

    $jam = Jam::factory()->create(['name' => 'Friday jam', 'starts_on' => today()->addDays(4)]);
    $soul = Set::factory()->for($jam)->create(['name' => 'Soul corner']);
    $valerie = Song::factory()->create(['title' => 'Valerie', 'artist' => 'Amy Winehouse']);
    $onValerie = SetSong::factory()->for($soul)->for($valerie)->create();
    Slot::factory()->for($onValerie)->forPart('vocals')->create(['person_id' => $val->person->id]);
    Slot::factory()->for($onValerie)->forPart('bass')->create(['person_id' => $sam->person->id]);
    Slot::factory()->for($onValerie)->forPart('drums')->create(['person_id' => null]);
    Set::factory()->for($jam)->create(['name' => 'Valhalla rising']);
    Jam::factory()->create(['name' => "Valentine's jam", 'starts_on' => today()->addMonth()]);

    $this->actingAs($sam)->getJson(route('api.v1.search', ['search' => 'val']))
        ->assertOk()
        ->assertJsonPath('data.order', ['songs', 'people', 'sets', 'jams'])
        ->assertJsonPath('data.songs.0.title', 'Valerie')
        ->assertJsonPath('data.songs.0.you_on', 'Friday jam')
        ->assertJsonPath('data.people.0.name', 'Val Okafor')
        ->assertJsonPath('data.people.0.parts', ['Vocals', 'Keys'])
        ->assertJsonPath('data.people.0.sets.0.name', 'Soul corner')
        ->assertJsonPath('data.people.0.sets.0.role', 'plays')
        ->assertJsonPath('data.people.0.sets.0.parts', [['part' => 'Vocals', 'songs' => 1]])
        ->assertJsonPath('data.sets.0.name', 'Valhalla rising')
        ->assertJsonPath('data.sets.0.when', 'coming_up')
        ->assertJsonPath('data.jams.0.name', "Valentine's jam");

    $this->actingAs($sam)->getJson(route('api.v1.search', ['search' => 'soul']))
        ->assertJsonPath('data.order', ['sets'])
        ->assertJsonPath('data.sets.0.open_parts', 1);
});

it('finds jams by venue, coming up first, then past ones latest first', function (): void {
    $crown = Venue::factory()->create(['name' => 'The Crown']);
    Jam::factory()->atVenue($crown)->finished()->create(['name' => 'Old jam', 'starts_on' => today()->subMonths(2)]);
    Jam::factory()->atVenue($crown)->finished()->create(['name' => 'Last jam', 'starts_on' => today()->subMonth()]);
    Jam::factory()->atVenue($crown)->create(['name' => 'Next jam', 'starts_on' => today()->addWeek()]);

    $this->actingAs(User::factory()->create())->getJson(route('api.v1.search', ['search' => 'crown']))
        ->assertJsonPath('data.order', ['jams'])
        ->assertJsonPath('data.jams.*.name', ['Next jam', 'Last jam', 'Old jam'])
        ->assertJsonPath('data.jams.0.venue', 'The Crown');
});

it('only finds what you could already see: no one else\'s private planned sets, no former or unconfirmed members', function (): void {
    $sam = User::factory()->create();
    Set::factory()->planned()->create(['name' => 'Secret set']);
    Set::factory()->planned()->create(['name' => 'Secret set looking', 'is_looking_for_performers' => true]);
    $mine = Set::factory()->planned()->create(['name' => 'Secret set of mine', 'owner_person_id' => $sam->person->id]);

    $this->actingAs($sam)->getJson(route('api.v1.search', ['search' => 'secret']))
        ->assertJsonPath('data.sets.*.name', ['Secret set looking', 'Secret set of mine'])
        ->assertJsonPath('data.sets.1.when', 'planned')
        ->assertJsonPath('data.sets.1.is_yours', true)
        ->assertJsonPath('data.sets.1.id', $mine->id);

    $gone = User::factory()->create();
    $gone->person->forceFill(['name' => 'Zed Former', 'anonymised_at' => now()])->save();
    $waiting = User::factory()->unverified()->create();
    $waiting->person->update(['name' => 'Zed Waiting']);
    $here = User::factory()->create();
    $here->person->update(['name' => 'Zed Here']);

    $this->actingAs($sam)->getJson(route('api.v1.search', ['search' => 'zed']))->assertJsonPath('data.people.*.name', ['Zed Here']);
});

it('says nothing was found, and needs something typed', function (): void {
    $sam = User::factory()->create();

    $this->actingAs($sam)->getJson(route('api.v1.search', ['search' => 'bohemian']))
        ->assertOk()
        ->assertJsonPath('data.order', [])
        ->assertJsonPath('data.songs', []);
    $this->actingAs($sam)->getJson(route('api.v1.search'))->assertUnprocessable();
});

it('is only for people signed in', function (): void {
    $this->getJson(route('api.v1.search', ['search' => 'x']))->assertUnauthorized();
});
