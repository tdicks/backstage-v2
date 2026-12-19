<?php

use App\Models\Capability;
use App\Models\Jam;
use App\Models\Part;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Song;
use App\Models\StandardSuggestion;
use App\Models\User;

it('finds a song, says what you can play on it and adds it to your set', function (): void {
    $user = User::factory()->create();
    $user->person->update(['name' => 'Sam']);
    $bass = Part::query()->where('key', 'bass')->sole();
    $user->person->parts()->attach($bass);
    $superstition = Song::factory()->create(['title' => 'Superstition', 'artist' => 'Stevie Wonder', 'duration_seconds' => 266]);
    Song::factory()->standard()->create(['title' => 'Valerie', 'artist' => 'Amy Winehouse']);
    $kerry = User::factory()->create()->person;
    $kerry->update(['name' => 'Kerry']);
    Capability::factory()->create(['person_id' => $kerry->id, 'song_id' => $superstition->id, 'part_id' => $bass->id]);
    SetSong::factory()->for(Set::factory()->for(Jam::factory()->finished()->create(['name' => 'Friday jam']))->create(['name' => 'Soul corner']))
        ->create(['song_id' => $superstition->id, 'played_at' => now()->subMonth()]);
    $set = Set::factory()->for(Jam::factory()->create(['name' => 'January jam']))->create(['owner_person_id' => $user->person->id, 'name' => 'Funk hour']);
    $this->actingAs($user);

    visit('/songbook')
        ->on()->mobile()
        ->assertSee('Valerie')
        ->type('input[placeholder="Find a song or who it\'s by"]', 'stevie')
        ->assertSee('Played once')
        ->assertDontSee('Valerie')
        ->screenshot(filename: 'songbook-list')
        ->click('a[href^="/songbook/"]:has-text("Superstition")')
        ->assertSee('Who can play it')
        ->click('[aria-label="I can play this"] button:text-is("Bass")')
        ->assertSee('You can play Superstition on bass')
        ->click('button:text-is("+ Add to one of your sets")')
        ->click('[aria-label="Add to Funk hour"]')
        ->assertSee('Added Superstition to Funk hour')
        ->screenshot(filename: 'songbook-song')
        ->assertNoJavaScriptErrors();

    expect(Capability::query()->where('person_id', $user->person->id)->sole()->part_id)->toBe($bass->id)
        ->and($set->setSongs()->sole()->song_id)->toBe($superstition->id);
});

it('lets an admin answer suggested standards', function (): void {
    $admin = User::factory()->admin()->create();
    $song = Song::factory()->create(['title' => 'Ace of Spades', 'artist' => 'Motörhead']);
    StandardSuggestion::factory()->for($song)->byBackstage(4)->create();
    $this->actingAs($admin);

    visit('/songbook')
        ->on()->mobile()
        ->click('[role="tab"]:has-text("Suggested")')
        ->assertSee('Played at 4 jams in the last year')
        ->screenshot(filename: 'songbook-suggested')
        ->click('button:text-is("Mark as a standard")')
        ->assertSee('Ace of Spades is a standard')
        ->assertNoJavaScriptErrors();

    expect($song->fresh()->is_standard)->toBeTrue();
});
