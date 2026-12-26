<?php

use App\Models\Jam;
use App\Models\Part;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\Song;
use App\Models\User;

it('searches everything from Home in a layer, opens a song and remembers the search (agreed 2026-12-26)', function (): void {
    $me = User::factory()->create();
    $val = User::factory()->create();
    $val->person->update(['name' => 'Val Okafor']);
    $val->person->parts()->attach(Part::query()->where('key', 'vocals')->pluck('id'));
    $jam = Jam::factory()->create(['name' => 'Friday jam', 'starts_on' => today()->addDays(4)]);
    $soul = Set::factory()->for($jam)->create(['name' => 'Soul corner']);
    $valerie = Song::factory()->create(['title' => 'Valerie', 'artist' => 'Amy Winehouse']);
    $onValerie = SetSong::factory()->for($soul)->for($valerie)->create();
    Slot::factory()->for($onValerie)->forPart('vocals')->create(['person_id' => $val->person->id]);
    $this->actingAs($me);

    visit('/')
        ->on()->mobile()
        ->click('button:text-is("Search everything")')
        ->assertQueryStringHas('find')
        ->assertSee('Find a song, a set, a jam or someone.')
        ->type('[aria-label="Search everything"] input', 'val')
        ->assertSeeIn('[aria-label="Songs"]', 'Valerie')
        ->assertPresent('[aria-label="People"] a[href="/people/'.$val->person->id.'"]')
        ->click('[aria-label="Songs"] a:has-text("Valerie")')
        ->assertPathIs('/songbook/'.$valerie->id)
        ->navigate('/')
        ->click('button:text-is("Search everything")')
        ->assertSeeIn('[aria-label="Recent searches"]', 'val')
        ->type('[aria-label="Search everything"] input', 'bohemian')
        ->assertSee('Nothing called “bohemian” yet.')
        ->click('button:text-is("Close")')
        ->assertQueryStringMissing('find')
        ->assertNoJavaScriptErrors();
});

it('opens a person\'s card from the people it finds', function (): void {
    $val = User::factory()->create();
    $val->person->update(['name' => 'Val Okafor']);
    $soul = Set::factory()->for(Jam::factory()->create(['name' => 'Friday jam', 'starts_on' => today()->addDays(4)]))->create(['name' => 'Soul corner']);
    Slot::factory()->for(SetSong::factory()->for($soul))->forPart('vocals')->create(['person_id' => $val->person->id]);
    $this->actingAs(User::factory()->create());

    visit('/')
        ->on()->mobile()
        ->click('button:text-is("Search everything")')
        ->type('[aria-label="Search everything"] input', 'val')
        ->click('[aria-label="People"] a:has-text("Val Okafor")')
        ->assertPathIs('/people/'.$val->person->id)
        ->assertPresent("h1:text-is('Val Okafor')")
        ->assertSee('Soul corner')
        ->assertNoJavaScriptErrors();
});
