<?php

use App\Models\Jam;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\Song;
use App\Models\User;

it('opens a jam from the list, signs up, says who is coming, and takes the name off again', function (): void {
    $user = User::factory()->create();
    $jam = Jam::factory()->create(['name' => 'Friday jam']);
    $set = Set::factory()->for($jam)->create(['name' => 'Early doors']);
    $valerie = SetSong::factory()->for($set)->for(Song::factory()->create(['title' => 'Valerie', 'artist' => 'Amy Winehouse']))->create();
    Slot::factory()->for($valerie)->forPart('vocals')->takenBy(Person::factory()->account()->create(['name' => 'Priya']))->create(['position' => 1]);
    $bass = Slot::factory()->for($valerie)->forPart('bass')->free()->create(['position' => 2]);
    $this->actingAs($user);

    visit('/jams')
        ->assertPresent('section[aria-label="Coming up"]')
        ->click('Friday jam')
        ->assertSee('Early doors')
        ->click('[aria-label="Sign up for bass on Valerie"]')
        ->click('[aria-label="Take bass on Valerie"]')
        ->assertPresent('[aria-label="Take your name off bass on Valerie"]')
        ->click('button:text-is("Going")')
        ->assertSee('✓ Going')
        ->screenshot(filename: 'jam-sheet')
        ->click('[aria-label="Take your name off bass on Valerie"]')
        ->click('[aria-label="Take my name off bass on Valerie"]')
        ->assertSee('Removed you from bass on Valerie')
        ->assertPresent('[aria-label="Sign up for bass on Valerie"]')
        ->assertNoJavaScriptErrors();

    expect($bass->fresh()->person_id)->toBeNull()
        ->and($jam->attendances()->sole()->person_id)->toBe($user->person->id);
});

it('keeps the jam header calm: details behind the when-and-where row, and the set filter in the address', function (): void {
    $this->actingAs(User::factory()->create());
    $jam = Jam::factory()->create(['name' => 'Friday jam']);
    $early = Set::factory()->for($jam)->create(['name' => 'Early doors']);
    $late = Set::factory()->for($jam)->create(['name' => 'Late night']);
    $valerie = SetSong::factory()->for($early)->for(Song::factory()->create(['title' => 'Valerie']))->create();
    Slot::factory()->for($valerie)->forPart('bass')->free()->create(['position' => 1]);
    $jolene = SetSong::factory()->for($late)->for(Song::factory()->create(['title' => 'Jolene']))->create();
    Slot::factory()->for($jolene)->forPart('vocals')->takenBy(Person::factory()->account()->create(['name' => 'Priya']))->create(['position' => 1]);

    visit("/jams/{$jam->id}")
        ->assertSee('Friday jam')
        ->assertSee('Are you going?')
        ->assertDontSee('Calendar')
        ->click('header button[aria-expanded="false"]')
        ->assertAttribute('a[href$="/calendar"]', 'href', "/api/v1/jams/{$jam->id}/calendar")
        ->click('button:has-text("Open parts")')
        ->assertQueryStringHas('show', 'open')
        ->assertSee('Valerie')
        ->assertDontSee('Jolene')
        ->screenshot(filename: 'jam-header')
        ->assertNoJavaScriptErrors();
});

it('opens the rest of the finished jams in place, and keeps them open after visiting one', function (): void {
    $this->actingAs(User::factory()->create());
    foreach (range(1, 7) as $week) {
        Jam::factory()->finished()->create(['name' => "Finished {$week}", 'starts_on' => now()->subWeeks($week)]);
    }

    visit('/jams')
        ->assertSee('Finished 5')
        ->assertDontSee('Finished 7')
        ->click('2 more')
        ->assertQueryStringHas('finished', 'all')
        ->assertSee('Finished 7')
        ->click('Finished 7')
        ->click('main button:has-text("Jams")')
        ->assertPresent('section[aria-label="Coming up"]')
        ->assertQueryStringHas('finished', 'all')
        ->assertSee('Finished 7')
        ->screenshot(filename: 'finished-jams')
        ->assertNoJavaScriptErrors();
});

it('puts the jam on the left and its sets on the right on a laptop, and keeps the phone order (agreed 2026-12-29)', function (): void {
    $this->actingAs(User::factory()->create());
    $jam = Jam::factory()->create(['name' => 'Friday jam', 'starts_on' => now()->addDays(3)->toDateString()]);
    foreach (['Early doors', 'Late night', 'Closing set'] as $name) {
        $set = Set::factory()->for($jam)->create(['name' => $name]);
        Slot::factory()->for(SetSong::factory()->for($set)->for(Song::factory()->create())->create())->forPart('bass')->free()->create(['position' => 1]);
    }
    $where = <<<'JS'
        (() => {
            const box = (element) => element.getBoundingClientRect();
            const sets = box(document.getElementById('jam-sets')), search = box(document.querySelector('input[placeholder="Find a set or a song"]'));
            const title = box(document.querySelector('h1'));
            return { setsBeside: sets.left > search.right, headingLevel: Math.abs(sets.top - title.top) < 24, searchUnderHeading: search.top > sets.bottom };
        })()
        JS;

    $laptop = visit("/jams/{$jam->id}")->resize(1440, 900)->assertSee('Early doors')->assertSee('Start a new set');
    expect($laptop->script($where))->toBe(['setsBeside' => true, 'headingLevel' => true, 'searchUnderHeading' => true]);
    $laptop->click('main button:has-text("Start a new set"):visible')->assertSee('Start set')->assertNoJavaScriptErrors();

    $phone = visit("/jams/{$jam->id}")->on()->mobile()->assertSee('Early doors');
    expect($phone->script($where))->toBe(['setsBeside' => false, 'headingLevel' => false, 'searchUnderHeading' => true]);
});

it('shows the pointing hand on everything you can click with a mouse, and not on what you type in (agreed 2026-12-29)', function (): void {
    $this->actingAs(User::factory()->create());
    $jam = Jam::factory()->create(['name' => 'Friday jam', 'starts_on' => now()->addDays(3)->toDateString()]);
    foreach (['Early doors', 'Late night', 'Closing set'] as $name) {
        $set = Set::factory()->for($jam)->create(['name' => $name]);
        Slot::factory()->for(SetSong::factory()->for($set)->for(Song::factory()->create())->create())->forPart('bass')->free()->create(['position' => 1]);
    }

    $page = visit("/jams/{$jam->id}")->resize(1440, 900)->assertSee('Early doors');
    $cursor = fn (string $selector): string => $page->script("getComputedStyle(document.querySelector('{$selector}')).cursor");

    expect($cursor('main button[aria-expanded]'))->toBe('pointer')
        ->and($cursor('[role="tab"]'))->toBe('pointer')
        ->and($cursor('main a[href="/jams"]'))->toBe('pointer')
        ->and($cursor('input[placeholder="Find a set or a song"]'))->not->toBe('pointer');
});
