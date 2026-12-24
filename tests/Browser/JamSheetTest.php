<?php

use App\Models\Jam;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\Song;
use App\Models\User;

it('opens a jam from the list, signs up, says who is coming, and takes the name off again', function (): void {
    $user = User::factory()->create();
    $jam = Jam::factory()->create(['name' => 'Friday jam']);
    $set = Set::factory()->for($jam)->create(['name' => 'Early doors']);
    $valerie = SetSong::factory()->for($set)->for(Song::factory()->create(['title' => 'Valerie', 'artist' => 'Amy Winehouse']))->create();
    Slot::factory()->for($valerie)->forPart('vocals')->takenBy(Person::factory()->account()->create(['name' => 'Priya']))->create(['position' => 1]);
    $bass = Slot::factory()->for($valerie)->forPart('bass')->free()->create(['position' => 2]);
    $this->actingAs($user);

    visit('/jams')
        ->assertPresent('section[aria-label="Coming up"]')
        ->click('Friday jam')
        ->assertSee('Early doors')
        ->click('[aria-label="Sign up for bass on Valerie"]')
        ->assertPresent('[aria-label="Take your name off bass on Valerie"]')
        ->click('button:text-is("Going")')
        ->assertSee('✓ Going')
        ->screenshot(filename: 'jam-sheet')
        ->click('[aria-label="Take your name off bass on Valerie"]')
        ->assertSee('Removed you from bass on Valerie')
        ->assertPresent('[aria-label="Sign up for bass on Valerie"]')
        ->assertNoJavaScriptErrors();

    expect($bass->fresh()->person_id)->toBeNull()
        ->and($jam->attendances()->sole()->person_id)->toBe($user->person->id);
});

it('keeps the jam header calm: details behind the when-and-where row, and the set filter in the address', function (): void {
    $this->actingAs(User::factory()->create());
    $jam = Jam::factory()->create(['name' => 'Friday jam']);
    $early = Set::factory()->for($jam)->create(['name' => 'Early doors']);
    $late = Set::factory()->for($jam)->create(['name' => 'Late night']);
    $valerie = SetSong::factory()->for($early)->for(Song::factory()->create(['title' => 'Valerie']))->create();
    Slot::factory()->for($valerie)->forPart('bass')->free()->create(['position' => 1]);
    $jolene = SetSong::factory()->for($late)->for(Song::factory()->create(['title' => 'Jolene']))->create();
    Slot::factory()->for($jolene)->forPart('vocals')->takenBy(Person::factory()->account()->create(['name' => 'Priya']))->create(['position' => 1]);

    visit("/jams/{$jam->id}")
        ->assertSee('Friday jam')
        ->assertSee('Are you going?')
        ->assertDontSee('Calendar')
        ->click('header button[aria-expanded="false"]')
        ->assertAttribute('a[href$="/calendar"]', 'href', "/api/v1/jams/{$jam->id}/calendar")
        ->click('button:has-text("Open parts")')
        ->assertQueryStringHas('show', 'open')
        ->assertSee('Valerie')
        ->assertDontSee('Jolene')
        ->screenshot(filename: 'jam-header')
        ->assertNoJavaScriptErrors();
});

it('opens the rest of the finished jams in place, and keeps them open after visiting one', function (): void {
    $this->actingAs(User::factory()->create());
    foreach (range(1, 7) as $week) {
        Jam::factory()->finished()->create(['name' => "Finished {$week}", 'starts_on' => now()->subWeeks($week)]);
    }

    visit('/jams')
        ->assertSee('Finished 5')
        ->assertDontSee('Finished 7')
        ->click('2 more')
        ->assertQueryStringHas('finished', 'all')
        ->assertSee('Finished 7')
        ->click('Finished 7')
        ->click('main button:has-text("Jams")')
        ->assertPresent('section[aria-label="Coming up"]')
        ->assertQueryStringHas('finished', 'all')
        ->assertSee('Finished 7')
        ->screenshot(filename: 'finished-jams')
        ->assertNoJavaScriptErrors();
});
