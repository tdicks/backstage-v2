<?php

use App\Models\Jam;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Song;
use App\Models\User;

it('lets the person running the set on stage tick songs off in the running order, with Undo, and not on the sheet', function (): void {
    $user = User::factory()->create();
    $user->person->update(['name' => 'Sam']);
    $set = Set::factory()->for(Jam::factory()->inSession()->create(['name' => 'Friday jam']))->create(['owner_person_id' => $user->person->id, 'name' => 'Heavy hour']);
    $set->jam->forceFill(['on_stage_set_id' => $set->id])->save();
    $sandman = SetSong::factory()->for($set)->create(['position' => 1, 'song_id' => Song::factory()->create(['title' => 'Enter Sandman', 'artist' => 'Metallica'])->id]);
    $paranoid = SetSong::factory()->for($set)->create(['position' => 2, 'song_id' => Song::factory()->create(['title' => 'Paranoid', 'artist' => 'Black Sabbath'])->id]);
    $this->actingAs($user);

    visit("/jams/{$set->jam_id}")
        // The sheet shows marks only while the jam is on (agreed 2026-12-25).
        ->assertNotPresent('[aria-label="Tick off Paranoid"]')
        ->click('section[aria-label="Now"] button[aria-label="Running order"]')
        ->click('[role="dialog"] [aria-label="Tick off Paranoid"]')
        ->assertSee('Paranoid ticked off as played')
        ->click('Undo')
        ->assertDontSee('Paranoid ticked off as played')
        ->click('[role="dialog"] button:text-is("✓ Enter Sandman played")')
        ->assertSee('Enter Sandman ticked off as played')
        ->assertPresent('[aria-label="Untick Enter Sandman"][aria-pressed="true"]')
        ->assertPresent('[aria-label="Tick off Paranoid"][aria-pressed="false"]')
        ->screenshot(filename: 'ticking-songs-off')
        ->assertNoJavaScriptErrors();

    expect($sandman->fresh()->played_at)->not->toBeNull()
        ->and($paranoid->fresh()->played_at)->toBeNull();
});

it('keeps the set on stage once every song is ticked, until whoever is running it says Finished (agreed 2026-12-25)', function (): void {
    $user = User::factory()->create();
    $set = Set::factory()->for(Jam::factory()->inSession()->create())->create(['owner_person_id' => $user->person->id, 'name' => 'Heavy hour']);
    $set->jam->forceFill(['on_stage_set_id' => $set->id])->save();
    SetSong::factory()->for($set)->create(['song_id' => Song::factory()->create(['title' => 'Paranoid'])->id]);
    $this->actingAs($user);

    visit("/jams/{$set->jam_id}")
        ->click('section[aria-label="Now"] button[aria-label="Running order"]')
        ->click('[role="dialog"] button:text-is("✓ Paranoid played")')
        ->assertSee('Paranoid ticked off as played')
        ->assertVisible('[role="dialog"] section[aria-label="On stage: Heavy hour"]')
        ->click('[role="dialog"] button:text-is("Finished")')
        ->assertSee('Heavy hour finished')
        ->assertNotPresent('[role="dialog"] section[aria-label="On stage: Heavy hour"]')
        ->assertNoJavaScriptErrors();

    expect($set->fresh()->played_at)->not->toBeNull()
        ->and($set->jam->fresh()->on_stage_set_id)->toBeNull();
});

it("keeps ticking off in the song's line once the jam is over, for an admin putting the record straight", function (): void {
    $user = User::factory()->admin()->create();
    $set = Set::factory()->for(Jam::factory()->finished()->create())->create(['owner_person_id' => $user->person->id]);
    $paranoid = SetSong::factory()->for($set)->create(['song_id' => Song::factory()->create(['title' => 'Paranoid'])->id]);
    $this->actingAs($user);

    visit("/jams/{$set->jam_id}")
        ->click('[aria-expanded="false"]:has-text("Paranoid")')
        ->click('[aria-label="Paranoid: lyrics, tab, play and changes"] button:text-is("✓ Played")')
        ->assertSee('Paranoid ticked off as played')
        ->assertNotPresent('[aria-label="Tick off Paranoid"]')
        ->assertNoJavaScriptErrors();

    expect($paranoid->fresh()->played_at)->not->toBeNull();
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
        ->assertNotPresent('[aria-label="Tick off Paranoid"]')
        ->assertNoJavaScriptErrors();
});
