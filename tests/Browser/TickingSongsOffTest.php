<?php

use App\Models\Jam;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Song;
use App\Models\User;

it("lets the person running a set tick songs off from the song's line, with Undo", function (): void {
    $user = User::factory()->create();
    $user->person->update(['name' => 'Sam']);
    $set = Set::factory()->for(Jam::factory()->inSession()->create(['name' => 'Friday jam']))->create(['owner_person_id' => $user->person->id, 'name' => 'Heavy hour']);
    $sandman = SetSong::factory()->for($set)->create(['position' => 1, 'song_id' => Song::factory()->create(['title' => 'Enter Sandman', 'artist' => 'Metallica'])->id]);
    $paranoid = SetSong::factory()->for($set)->create(['position' => 2, 'song_id' => Song::factory()->create(['title' => 'Paranoid', 'artist' => 'Black Sabbath'])->id]);
    $this->actingAs($user);

    visit("/jams/{$set->jam_id}")
        ->click('[aria-expanded="false"]:has-text("Paranoid")')
        ->click('[aria-label="Paranoid: lyrics, tab, play and changes"] button:text-is("✓ Played")')
        ->assertSee('Paranoid ticked off as played')
        ->click('Undo')
        ->assertDontSee('Paranoid ticked off as played')
        ->click('[aria-expanded="false"]:has-text("Enter Sandman")')
        ->click('[aria-label="Enter Sandman: lyrics, tab, play and changes"] button:text-is("✓ Played")')
        ->assertSee('Enter Sandman ticked off as played')
        // Both songs stay open; Sandman now offers to take it back.
        ->assertPresent('[aria-label="Enter Sandman: lyrics, tab, play and changes"] button:text-is("Not played after all")')
        ->assertPresent('[aria-label="Paranoid: lyrics, tab, play and changes"] button:text-is("✓ Played")')
        ->screenshot(filename: 'ticking-songs-off')
        ->assertNoJavaScriptErrors();

    expect($sandman->fresh()->played_at)->not->toBeNull()
        ->and($paranoid->fresh()->played_at)->toBeNull();
});

it("doesn't offer ticking off to people who aren't running the set", function (): void {
    $set = Set::factory()->for(Jam::factory()->inSession()->create())->create();
    SetSong::factory()->for($set)->create(['song_id' => Song::factory()->create(['title' => 'Paranoid'])->id]);
    $this->actingAs(User::factory()->create());

    visit("/jams/{$set->jam_id}")
        ->assertSee('Paranoid')
        ->click('[aria-expanded="false"]:has-text("Paranoid")')
        ->assertSee('Lyrics')
        ->assertNotPresent('button:text-is("✓ Played")')
        ->assertNoJavaScriptErrors();
});
