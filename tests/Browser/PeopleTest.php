<?php

use App\Models\Jam;
use App\Models\Part;
use App\Models\Set;
use App\Models\User;

it('finds who plays keys in People and opens their card, then one of their sets (agreed 2026-12-26)', function (): void {
    $sam = User::factory()->create();
    $sam->person->update(['name' => 'Sam Okafor']);
    $priya = User::factory()->create();
    $priya->person->update(['name' => 'Priya Shah']);
    $priya->person->forceFill(['bio' => 'Soul, funk and anything with a key change.'])->save();
    $priya->person->parts()->attach(Part::query()->whereIn('key', ['vocals', 'keys'])->pluck('id'));
    $lee = User::factory()->create();
    $lee->person->update(['name' => 'Lee Morgan']);
    $jam = Jam::factory()->create(['name' => 'Friday jam', 'starts_on' => today()->addDays(4)]);
    $set = Set::factory()->for($jam)->create(['name' => 'Soul corner', 'owner_person_id' => $priya->person->id]);
    $this->actingAs($sam);

    visit('/you')
        ->on()->mobile()
        ->click('a[href="/you/people"]')
        ->assertPresent("h1:text-is('People')")
        ->assertSee('Lee Morgan')
        ->click('[role="tab"]:has-text("Keys")')
        ->assertDontSee('Lee Morgan')
        ->click("a[href=\"/people/{$priya->person->id}\"]")
        ->assertPresent("h1:text-is('Priya Shah')")
        ->assertSee('Plays vocals, keys')
        ->assertSee('Soul, funk and anything with a key change.')
        ->assertSee('Friday jam')
        ->click("a[href=\"/sets/{$set->id}\"]")
        ->assertSee('Soul corner')
        ->assertNoJavaScriptErrors();
});

it('opens your own card from About you, with prompts for what is missing', function (): void {
    $sam = User::factory()->create();
    $sam->person->update(['name' => 'Sam Okafor']);
    $this->actingAs($sam);

    visit('/you/about')
        ->on()->mobile()
        ->click("a[href=\"/people/{$sam->person->id}\"]")
        ->assertPresent("h1:text-is('Sam Okafor')")
        ->assertSee('Add a photo')
        ->assertSee('Say what you play')
        ->assertSee('About you')
        ->assertNoJavaScriptErrors();
});
