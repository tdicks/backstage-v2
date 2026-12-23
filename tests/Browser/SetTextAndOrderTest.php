<?php

use App\Models\Jam;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Song;
use App\Models\User;

it('lets the person running a set describe it, note a song and reorder the songs', function (): void {
    $user = User::factory()->create();
    $user->person->update(['name' => 'Priya']);
    $jam = Jam::factory()->create(['name' => 'Friday jam']);
    $set = Set::factory()->for($jam)->create(['owner_person_id' => $user->person->id, 'name' => 'Soul corner']);
    $songs = collect(['Valerie', 'Respect', 'Sunshine'])->map(fn (string $title, int $index): SetSong => SetSong::factory()
        ->for($set)->for(Song::factory()->create(['title' => $title]))->create(['position' => $index + 1]));
    $this->actingAs($user);

    $page = visit("/sets/{$set->id}")
        ->click('[aria-label="Set options"]')
        ->click('button:has-text("Name and description")')
        ->type('[name="description"]', 'Mellow soul to warm the room up.')
        ->assertSee('Not saved yet')
        ->click('button:text-is("Save")')
        ->assertSee('Saved Soul corner')
        ->click('[aria-label="Set options"]')
        ->click('[aria-expanded="false"]:has-text("Respect")')
        ->type('[aria-label="Note on Respect"]', 'Key of C')
        ->click('[aria-expanded="true"]:has-text("Respect")')
        ->assertSee('Key of C')
        ->click('[aria-label="Set options"]')
        ->click('button:has-text("Song order")')
        ->assertSee('Drag ≡ or use the arrows')
        ->click('[aria-label="Move Sunshine up"]')
        ->assertSee('Moved Sunshine up')
        ->click('[aria-label="Move Sunshine up"]')
        ->screenshot(filename: 'reordering-songs')
        ->click('button:has-text("Song order")')
        ->assertSee('Sunshine, Valerie and Respect')
        ->screenshot(filename: 'set-text-and-order')
        ->assertNoJavaScriptErrors();

    expect($set->fresh()->description)->toBe('Mellow soul to warm the room up.')
        ->and($songs[1]->fresh()->notes)->toBe('Key of C')
        ->and($set->setSongs()->with('song')->orderBy('position')->get()->pluck('song.title')->all())->toBe(['Sunshine', 'Valerie', 'Respect']);
});
