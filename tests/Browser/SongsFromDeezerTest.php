<?php

use App\Models\Set;
use App\Models\Song;
use App\Models\User;
use Illuminate\Support\Facades\Http;

it('adds a song found on Deezer to the set and the songbook in one tap', function (): void {
    Http::fake(['api.deezer.com/search?*' => Http::response(['data' => [[
        'id' => 2114406,
        'title' => 'Symphony of Destruction (Remastered 2004)',
        'title_version' => '(Remastered 2004)',
        'duration' => 242,
        'rank' => 800000,
        'artist' => ['id' => 1, 'name' => 'Megadeth'],
        'album' => ['id' => 2, 'title' => 'Countdown to Extinction'],
    ]]])]);
    $user = User::factory()->create();
    $set = Set::factory()->create(['owner_person_id' => $user->person->id, 'name' => "Sam's set"]);
    $this->actingAs($user);

    visit("/jams/{$set->jam_id}")
        ->on()->mobile()
        ->click('internal:text="+ Add a song"s')
        ->type('input[placeholder="Type a song or who it\'s by"]', 'Megadeth - Symphony')
        ->assertSee('From Deezer')
        ->assertSee('Countdown to Extinction · 4:02')
        ->screenshot(filename: 'songs-from-deezer')
        ->click('[aria-label="Add Symphony of Destruction by Megadeth, from Deezer"]')
        ->assertSee('Added Symphony of Destruction')
        ->assertNoJavaScriptErrors();

    expect(Song::query()->sole())
        ->title->toBe('Symphony of Destruction')
        ->source_id->toBe('2114406')
        ->duration_seconds->toBe(242)
        ->and($set->setSongs()->sole()->song->title)->toBe('Symphony of Destruction');
});
