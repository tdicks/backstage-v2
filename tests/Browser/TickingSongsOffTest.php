<?php

use App\Models\Jam;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Song;
use App\Models\User;

it('lets the person running a set tick songs off on the night, with Undo', function (): void {
    $user = User::factory()->create();
    $user->person->update(['name' => 'Sam']);
    $set = Set::factory()->for(Jam::factory()->inSession()->create(['name' => 'Friday jam']))->create(['owner_person_id' => $user->person->id, 'name' => 'Heavy hour']);
    $sandman = SetSong::factory()->for($set)->create(['position' => 1, 'song_id' => Song::factory()->create(['title' => 'Enter Sandman', 'artist' => 'Metallica'])->id]);
    $paranoid = SetSong::factory()->for($set)->create(['position' => 2, 'song_id' => Song::factory()->create(['title' => 'Paranoid', 'artist' => 'Black Sabbath'])->id]);
    $this->actingAs($user);

    visit("/jams/{$set->jam_id}")
        ->click('[aria-label="Tick off Paranoid as played"]')
        ->assertSee('Paranoid ticked off as played')
        ->click('Undo')
        ->assertPresent('[aria-label="Tick off Paranoid as played"]')
        ->click('[aria-label="Tick off Enter Sandman as played"]')
        ->assertPresent('[aria-label="Enter Sandman: played. Untick"]')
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
        ->assertNotPresent('[aria-label="Tick off Paranoid as played"]')
        ->assertNoJavaScriptErrors();
});
