<?php

use App\Models\Jam;
use App\Models\Part;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\Song;
use App\Models\User;

it('opens from Home, signs you up from a note that stays put, and sorts by people (agreed 2026-12-28)', function (): void {
    $jo = User::factory()->create();
    $jo->person->update(['name' => 'Jo Reid']);
    $jo->person->parts()->sync(Part::query()->whereIn('key', ['keys', 'vocals'])->pluck('id'));
    $sam = Person::factory()->create(['name' => 'Sam Reid']);
    $jam = Jam::factory()->create(['name' => 'Friday jam', 'starts_on' => now()->addDays(3)->toDateString()]);
    $set = Set::factory()->for($jam)->create(['name' => "Priya Shah's set", 'position' => 1]);
    $superstition = SetSong::factory()->for($set)->for(Song::factory()->create(['title' => 'Superstition']))->create(['position' => 1]);
    Slot::factory()->for($superstition)->forPart('bass')->takenBy($sam)->create(['position' => 1]);
    $keys = Slot::factory()->for($superstition)->forPart('keys')->free()->create(['position' => 2]);
    Slot::factory()->for($superstition)->forPart('drums')->free()->create(['position' => 3]);
    foreach (['Valerie', 'Rehab', 'Respect'] as $index => $title) {
        Slot::factory()->for(SetSong::factory()->for($set)->for(Song::factory()->create(['title' => $title]))->create(['position' => $index + 2]))->forPart('vocals')->free()->create();
    }
    $soul = Set::factory()->for($jam)->create(['name' => 'Soul corner', 'position' => 2]);
    Slot::factory()->for(SetSong::factory()->for($soul)->for(Song::factory()->create(['title' => 'Hey Ya!']))->create())->forPart('drums')->free()->create();
    $this->actingAs($jo);

    $page = visit('/')
        ->on()->mobile()
        ->click('1 more ›')
        ->assertSee('Parts you could play')
        ->assertSee('Friday jam')
        ->assertSee('Sam Reid')
        ->click('button[aria-label="Sign up for keys on Superstition"]')
        ->assertSee("You're on keys for Superstition")
        ->assertPresent('[role="group"][aria-label="Keys, You"]')
        ->assertSee('Superstition')
        ->assertNoJavaScriptErrors();

    expect($keys->fresh()->person_id)->toBe($jo->person->id);

    // Drums, most people first: Priya Shah's set (Sam and you) before Soul corner (nobody yet).
    visit('/parts?part='.Part::query()->where('key', 'drums')->value('id').'&order=most')
        ->on()->mobile()
        ->assertSee('Most people')
        ->assertSeeIn('main article:first-of-type', "Priya Shah's set")
        ->assertSee('Hey Ya!')
        ->assertNoJavaScriptErrors();
});
