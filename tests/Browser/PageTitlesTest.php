<?php

use App\Models\Jam;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Song;
use App\Models\User;

it('titles each tab with the page’s subject and the app (agreed 2026-12-30)', function (): void {
    $this->actingAs(User::factory()->create());
    $jam = Jam::factory()->create(['name' => 'Friday jam', 'starts_on' => today()->addDays(3)]);
    $set = Set::factory()->for($jam)->create(['name' => 'Soul corner']);
    $song = Song::factory()->create(['title' => 'Superstition']);
    SetSong::factory()->for($set)->for($song)->create();
    $title = fn ($page): string => $page->script('document.title');

    expect($title(visit('/')->assertSee('Next jam')))->toBe('Home · Backstage')
        ->and($title(visit('/jams')->assertSee('Friday jam')))->toBe('Jams · Backstage')
        ->and($title(visit("/jams/{$jam->id}")->assertSee('Soul corner')))->toBe('Friday jam · Backstage')
        ->and($title(visit("/jams/{$jam->id}/going")->assertSee('Who’s going')))->toBe('Who’s going · Backstage')
        ->and($title(visit("/sets/{$set->id}")->assertSee('Superstition')))->toBe('Soul corner · Backstage')
        ->and($title(visit("/songbook/{$song->id}")->assertSee('Who knows this song')))->toBe('Superstition · Backstage')
        ->and($title(visit('/you/preferences')->assertSee('Preferences')))->toBe('Preferences · Backstage');
});

it('titles the signed-out pages too', function (): void {
    expect(visit('/login')->assertSee('Log in')->script('document.title'))->toBe('Log in · Backstage');
});
