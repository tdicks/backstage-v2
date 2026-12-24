<?php

use App\Models\Jam;
use App\Models\Part;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\Song;
use App\Models\User;

it('shows the open parts you play on every set, and the pills never widen the page on a phone', function (): void {
    $user = User::factory()->create();
    $drums = Part::query()->where('name', 'Drums')->first() ?? Part::factory()->create(['name' => 'Drums']);
    $user->person->parts()->sync([$drums->id]);
    $jam = Jam::factory()->create(['name' => 'Friday jam', 'starts_on' => today()->addWeek()]);

    foreach (['Pop punk night', 'Soul corner', 'Funk hour'] as $position => $name) {
        $set = Set::factory()->for($jam)->create(['name' => $name, 'position' => $position + 1]);

        foreach (['Basket Case', 'Respect'] as $order => $title) {
            $song = SetSong::factory()->for($set)->create(['position' => $order + 1]);
            $isOpen = $name !== 'Funk hour' && $title === 'Basket Case';
            Slot::factory()->for($song)->create(['part_id' => $drums->id, 'position' => 1, 'person_id' => $isOpen ? null : Person::factory()->create()->id]);
        }
    }

    $this->actingAs($user);

    $page = visit("/jams/{$jam->id}")
        ->on()->mobile()
        ->click('[role="tab"]:has-text("Parts you play")')
        ->assertSee('Showing drums, the parts you play.')
        ->assertPresent('article[aria-label="Pop punk night"]')
        ->assertPresent('article[aria-label="Soul corner"]')
        ->assertMissing('article[aria-label="Funk hour"]');

    expect($page->script('document.documentElement.scrollWidth <= window.innerWidth'))->toBeTrue();
    $page->assertNoJavaScriptErrors();
});

it('finds a song on a jam, opening only the set it is on', function (): void {
    $jam = Jam::factory()->create(['name' => 'Friday jam', 'starts_on' => today()->addWeek()]);

    foreach (['Pop punk night', 'Soul corner', 'Funk hour'] as $position => $name) {
        $set = Set::factory()->for($jam)->create(['name' => $name, 'position' => $position + 1]);
        SetSong::factory()->for($set)->create(['position' => 1, 'song_id' => Song::factory()->create(['title' => $name === 'Soul corner' ? 'Respect' : "Song for {$name}"])->id]);
    }

    $this->actingAs(User::factory()->create());

    visit("/jams/{$jam->id}")
        ->on()->mobile()
        ->type('input[placeholder="Find a set or a song"]', 'respect')
        ->assertPresent('article[aria-label="Soul corner"] [aria-expanded="true"]')
        ->assertSee('Respect')
        ->assertMissing('article[aria-label="Funk hour"]')
        ->assertNoJavaScriptErrors();
});
