<?php

use App\Models\Jam;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\SlotInterest;
use App\Models\Song;
use App\Models\User;

it('says you are interested in a free part on a phone, shows it on the note, and takes it back (agreed 2026-12-21)', function (): void {
    $me = User::factory()->create();
    $sam = User::factory()->create();
    $sam->person->update(['name' => 'Sam']);
    $jam = Jam::factory()->create(['starts_on' => today()->addDays(8)->toDateString()]);
    $set = Set::factory()->for($jam)->create(['name' => 'Early doors']);
    $song = SetSong::factory()->for($set)->for(Song::factory()->create(['title' => 'Valerie']))->create();
    $drums = Slot::factory()->for($song)->forPart('drums')->create(['position' => 1]);
    SlotInterest::factory()->for($drums)->create(['person_id' => $sam->person->id]);
    $this->actingAs($me);

    $page = visit("/sets/{$set->id}")->on()->mobile()
        ->assertSee('1 interested')
        ->click('button[aria-label="Sign up for drums on Valerie, 1 interested"]')
        ->assertSee('Drums on Valerie is free')
        ->assertSee('Sam is interested');
    $line = <<<'JS'
        (() => {
            const buttons = [...document.querySelectorAll('[role="group"] button')].map((button) => button.getBoundingClientRect());
            return { fits: buttons.every((box) => box.left >= 0 && box.right <= innerWidth), count: buttons.length };
        })()
        JS;
    expect($page->script($line))->toBe(['fits' => true, 'count' => 3]);
    $page->screenshot(filename: 'interested-free-line');

    $page->click('button[aria-label="I’m interested in drums on Valerie"]')
        ->assertSee('You’re interested in drums on Valerie')
        ->assertPresent('button[aria-label="Sign up for drums on Valerie, You’re interested"]');
    expect(SlotInterest::query()->where('person_id', $me->person->id)->exists())->toBeTrue();
    $page->screenshot(filename: 'interested-note');

    $page->click('button[aria-label="Sign up for drums on Valerie, You’re interested"]')
        ->click('button[aria-label="Not interested in drums on Valerie now"]')
        ->assertPresent('button[aria-label="Sign up for drums on Valerie, 1 interested"]')
        ->assertNoJavaScriptErrors();
    expect(SlotInterest::query()->where('person_id', $me->person->id)->exists())->toBeFalse();
});

it('offers a free part you are interested in on Home, and Take it puts you on (agreed 2026-12-21)', function (): void {
    $me = User::factory()->create();
    $jam = Jam::factory()->create(['starts_on' => today()->addDays(8)->toDateString()]);
    $set = Set::factory()->for($jam)->create(['name' => 'Early doors']);
    $song = SetSong::factory()->for($set)->for(Song::factory()->create(['title' => 'Valerie']))->create();
    $drums = Slot::factory()->for($song)->forPart('drums')->create(['position' => 1]);
    SlotInterest::factory()->for($drums)->create(['person_id' => $me->person->id]);
    $this->actingAs($me);

    $page = visit('/')->on()->mobile()
        ->assertSee('Drums on Valerie is still free. You said you might play it.')
        ->assertPresent('a[data-needs-you="0"]');
    $page->screenshot(filename: 'interested-home');

    $page->click('button[aria-label="Take drums on Valerie"]')
        ->assertSee("You're on drums for Valerie")
        ->assertNoJavaScriptErrors();
    expect($drums->fresh()->person_id)->toBe($me->person->id)
        ->and(SlotInterest::query()->where('person_id', $me->person->id)->exists())->toBeFalse();
});

it('lets the runner say they might play a free part, under the name field, with interested people first (agreed 2027-01-01)', function (): void {
    $me = User::factory()->create();
    $sam = User::factory()->create();
    $sam->person->update(['name' => 'Sam']);
    $jam = Jam::factory()->create(['starts_on' => today()->addDays(8)->toDateString()]);
    $set = Set::factory()->for($jam)->create(['name' => 'Motown medley', 'owner_person_id' => $me->person->id]);
    $song = SetSong::factory()->for($set)->for(Song::factory()->create(['title' => 'Superstition']))->create();
    $drums = Slot::factory()->for($song)->forPart('drums')->create(['position' => 1]);
    SlotInterest::factory()->for($drums)->create(['person_id' => $sam->person->id]);
    $this->actingAs($me);

    $page = visit("/sets/{$set->id}")->on()->mobile()
        ->click("button[aria-label=\"Who's playing drums on Superstition?, 1 interested\"]")
        ->assertSee('Interested')
        ->assertSee('I’m interested in drums');
    $page->screenshot(filename: 'interested-runner-tray');

    $page->click('button[aria-label="I’m interested in drums on Superstition"]')
        ->assertSee('You’re interested in drums on Superstition')
        ->assertNoJavaScriptErrors();
    expect(SlotInterest::query()->where('person_id', $me->person->id)->exists())->toBeTrue();
});
