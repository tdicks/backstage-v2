<?php

use App\Models\Jam;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\Song;
use App\Models\User;

it("lists your sets and opens one on the jam's sheet", function (): void {
    $user = User::factory()->create();
    $priya = Person::factory()->create(['name' => 'Priya']);
    $jam = Jam::factory()->inSession()->create(['name' => 'Friday jam']);
    $priyas = Set::factory()->for($jam)->create(['name' => "Priya's set", 'owner_person_id' => $priya->id, 'position' => 1]);
    $valerie = SetSong::factory()->for($priyas)->create(['song_id' => Song::factory()->create(['title' => 'Valerie'])->id]);
    Slot::factory()->for($valerie)->forPart('bass')->create(['person_id' => $user->person->id]);
    $funk = Set::factory()->for($jam)->create(['name' => 'Funk hour', 'owner_person_id' => $user->person->id, 'position' => 2]);
    $superstition = SetSong::factory()->for($funk)->create(['song_id' => Song::factory()->create(['title' => 'Superstition'])->id]);
    Slot::factory()->for($superstition)->forPart('drums')->create();
    $this->actingAs($user);

    visit('/my-sets')
        ->on()->mobile()
        ->assertPathIs('/sets')
        ->assertSee('Tonight · Friday jam')
        ->assertSee('drums free')
        ->assertSee("You're on 1 song")
        ->screenshot(filename: 'sets')
        ->click('a[aria-label="Funk hour, Friday jam"]')
        ->assertPathIs("/sets/{$funk->id}")
        ->assertSee('Superstition')
        ->assertSee('Sets')
        ->assertNoJavaScriptErrors();
});

it('plans a set, puts it on a jam, and takes it back off with Undo', function (): void {
    $user = User::factory()->create();
    $jam = Jam::factory()->create(['name' => 'Friday jam', 'starts_on' => now()->addWeek()->toDateString()]);
    $set = Set::factory()->planned()->create(['name' => 'Soul corner', 'owner_person_id' => $user->person->id]);
    SetSong::factory()->for($set)->create(['song_id' => Song::factory()->create(['title' => 'Respect'])->id]);
    $this->actingAs($user);

    $page = visit('/sets?filter=planned')
        ->on()->mobile()
        ->assertSee('Not on a jam yet')
        ->click('a[aria-label="Soul corner, planned"]')
        ->assertPathIs("/sets/{$set->id}")
        ->assertSee('Only you can see this set until scheduled')
        ->assertSee('Respect')
        ->click('[aria-label="Set options"]')
        ->click('button:has-text("Not on a jam yet")')
        ->screenshot(filename: 'planned-set')
        ->click('button[aria-label^="Schedule for Friday jam"]')
        ->assertSee('Scheduled Soul corner for Friday jam')
        ->assertPathIs("/sets/{$set->id}")
        ->assertSee('Sign-ups open')
        ->assertSee('Respect');

    expect($set->fresh()->jam_id)->toBe($jam->id);

    $page->click('button:text-is("Undo"):visible')
        ->assertPathIs("/sets/{$set->id}")
        ->assertSee('not on a jam yet')
        ->assertNoJavaScriptErrors();

    expect($set->fresh()->jam_id)->toBeNull();
});

it('opens a set on a jam on its own page, and goes back to the jam', function (): void {
    $user = User::factory()->create();
    $jam = Jam::factory()->create(['name' => 'Friday jam', 'starts_on' => now()->addWeek()->toDateString()]);
    Set::factory()->for($jam)->create(['name' => 'Openers', 'owner_person_id' => Person::factory()->create(['name' => 'Priya'])->id, 'position' => 1]);
    $set = Set::factory()->for($jam)->create(['name' => 'Soul corner', 'owner_person_id' => $user->person->id, 'position' => 2, 'description' => 'Soul and funk, nothing too fast.']);
    $respect = SetSong::factory()->for($set)->create(['song_id' => Song::factory()->create(['title' => 'Respect', 'artist' => 'Aretha Franklin'])->id]);
    Slot::factory()->for($respect)->forPart('bass')->create();
    Slot::factory()->for($respect)->forPart('vocals')->create(['person_id' => $user->person->id]);
    $this->actingAs($user);

    visit("/jams/{$jam->id}")
        ->on()->mobile()
        ->assertSee('Openers')
        ->screenshot(filename: 'jam-open-set')
        ->click('a[aria-label="Manage Soul corner"]')
        ->assertPathIs("/sets/{$set->id}")
        ->assertSee('Sign-ups open')
        ->assertSee('2nd up')
        ->assertSee('Soul and funk, nothing too fast.')
        ->assertSee('1 song · 1 open part')
        ->assertDontSee('Openers')
        ->screenshot(filename: 'set-page')
        ->click('button:text-is("Friday jam")')
        ->assertPathIs("/jams/{$jam->id}")
        ->assertSee('Openers')
        ->assertNoJavaScriptErrors();
});

it("opens a song's notes on the Sets page, and the rest of the card opens the set", function (): void {
    $user = User::factory()->create();
    $priya = Person::factory()->create(['name' => 'Priya']);
    $jam = Jam::factory()->create(['name' => 'Friday jam', 'starts_on' => now()->addWeek()->toDateString()]);
    $priyas = Set::factory()->for($jam)->create(['name' => "Priya's set", 'owner_person_id' => $priya->id]);
    $valerie = SetSong::factory()->for($priyas)->create(['song_id' => Song::factory()->create(['title' => 'Valerie'])->id]);
    $bass = Slot::factory()->for($valerie)->forPart('bass')->create(['person_id' => $user->person->id]);
    Slot::factory()->for($valerie)->forPart('drums')->create();
    $planned = Set::factory()->planned()->create(['name' => 'Soul corner', 'owner_person_id' => $user->person->id]);
    SetSong::factory()->for($planned)->create(['song_id' => Song::factory()->create(['title' => 'Respect'])->id]);
    $this->actingAs($user);

    $page = visit('/sets')
        ->on()->mobile()
        ->assertSee('Valerie')
        ->click('Valerie')
        ->click('button[aria-label="Take your name off bass on Valerie"]')
        ->assertSee('Removed you from bass on Valerie')
        ->assertPathIs('/sets');

    expect($bass->fresh()->person_id)->toBeNull();

    $page->click('text=Not on a jam yet · 1 song')
        ->assertPathIs("/sets/{$planned->id}")
        ->assertNoJavaScriptErrors();
});
