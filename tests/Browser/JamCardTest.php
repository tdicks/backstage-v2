<?php

use App\Models\Attendance;
use App\Models\Jam;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\Song;
use App\Models\User;

it('answers going on a jam card, and folds down the songs you are on', function (): void {
    $user = User::factory()->create();
    $jo = Person::factory()->create(['name' => 'Jo Bloggs']);
    $jam = Jam::factory()->create(['name' => 'Friday jam', 'starts_on' => now()->addDays(3)->toDateString(), 'start_time' => '20:00', 'end_time' => '00:00']);
    $set = Set::factory()->for($jam)->create(['name' => 'Soul corner', 'owner_person_id' => $jo->id]);
    foreach (['Respect', 'The Camper Velourium III: Al the Killer'] as $position => $title) {
        $song = SetSong::factory()->for($set)->create(['song_id' => Song::factory()->create(['title' => $title])->id, 'position' => $position + 1]);
        Slot::factory()->for($song)->forPart('bass')->create(['person_id' => $user->person->id, 'position' => 1]);
    }
    // A long title on two parts stays one song: its tags stack beside it.
    Slot::factory()->for($song)->forPart('vocals')->create(['person_id' => $user->person->id, 'position' => 2]);
    Attendance::factory()->for($jam)->for(Person::factory()->create(['name' => 'Priya Shah']))->create();
    $this->actingAs($user);

    visit('/jams')
        ->on()->mobile()
        ->assertSee('Are you going?')
        ->click('button:text-is("Going")')
        ->assertSee('✓ Going')
        ->assertSee('2 going')
        // Then, optionally, roughly when you'll arrive (agreed 2026-12-24).
        ->screenshot(filename: 'arriving-around')
        ->click('[aria-label="Arriving around"] button:text-is("9pm")')
        ->assertSee('✓ Going · from about 9pm')
        ->assertDontSee('Respect')
        ->click('button:has-text("You’re on 2 songs")')
        ->assertSee('Respect')
        // No place for members: the order is the host's and admins' (user decision 2027-01-01).
        ->assertSee('Jo Bloggs’s set')
        ->assertDontSee('1st up')
        ->assertSee('The Camper Velourium III: Al the Killer')
        ->screenshot(filename: 'jam-card')
        ->click('a:has-text("Show on jam page")')
        ->assertPathIs("/jams/{$jam->id}")
        ->assertNoJavaScriptErrors();

    expect($user->person->attendances()->sole())
        ->status->value->toBe('coming')
        ->arrivingAtForPeople()->toBe('21:00');
});

it('puts a calendar beside the jams on a laptop, marking jam days and yours, and goes to a jam from its day; none on a phone (agreed 2026-12-30, board T1)', function (): void {
    $me = User::factory()->create();
    $this->actingAs($me);
    $month = today()->addMonthNoOverflow()->startOfMonth();
    $friday = Jam::factory()->create(['name' => 'Friday jam', 'starts_on' => $month->copy()->addDays(2)]);
    Attendance::factory()->for($friday)->for($me->person)->create();
    Jam::factory()->create(['name' => 'Blues night', 'starts_on' => $month->copy()->addDays(9)]);
    $later = Jam::factory()->create(['name' => 'Soul night', 'starts_on' => $month->copy()->addMonthNoOverflow()->addDays(4)]);
    $where = <<<'JS'
        (() => {
            const calendar = document.querySelector('section[aria-label="Calendar"]');
            const card = document.querySelector('article[aria-label="Blues night"]').getBoundingClientRect();
            const level = Math.abs(document.querySelector('h1').getBoundingClientRect().top - document.querySelector('[id^="jams-20"]').getBoundingClientRect().top) < 16;
            return calendar === null ? null : { beside: card.left > calendar.getBoundingClientRect().right, level, days: [...calendar.querySelectorAll('tbody button')].map((day) => day.getAttribute('aria-label')) };
        })()
        JS;

    $laptop = visit('/jams')->resize(1440, 900)->assertSee('Blues night');
    expect($laptop->script($where))->toBe(['beside' => true, 'level' => true, 'days' => [
        'Friday jam, '.$friday->starts_on->format('D j M').', you’re going',
        'Blues night, '.$month->copy()->addDays(9)->format('D j M'),
    ]]);

    $laptop->click('button[aria-label="Later month"]')
        ->click('section[aria-label="Calendar"] tbody button')
        ->assertPresent("#jam-{$later->id}.set-arrived");

    $phone = visit('/jams')->on()->mobile()->assertSee('Blues night');
    expect($phone->script($where))->toBeNull();
    $phone->assertNoJavaScriptErrors();
});

it('keeps the find box under the title on a laptop however long the list of jams is', function (): void {
    $this->actingAs(User::factory()->create());
    foreach (range(1, 8) as $month) {
        Jam::factory()->create(['name' => "Jam {$month}", 'starts_on' => today()->addMonthsNoOverflow($month)->startOfMonth()->addDays(3)]);
    }

    $page = visit('/jams')->resize(1440, 900)->assertSee('Jam 8');
    $gap = $page->script('document.querySelector(\'input[placeholder="Find a jam, set or song"]\').getBoundingClientRect().top - document.querySelector("h1").getBoundingClientRect().bottom');
    expect($gap)->toBeLessThan(40);
});

it('finds jams by name or by a song on them, finished ones too, saying why, and marks only their days (agreed 2026-12-30, board T3)', function (): void {
    $this->actingAs(User::factory()->create());
    $month = today()->addMonthNoOverflow()->startOfMonth();
    Jam::factory()->create(['name' => 'Blues night', 'starts_on' => $month->copy()->addDays(9)]);
    Jam::factory()->create(['name' => 'Soul night', 'starts_on' => $month->copy()->addDays(2)]);
    $old = Jam::factory()->finished()->create(['name' => 'Friday jam', 'starts_on' => today()->subDays(40)]);
    SetSong::factory()->for(Set::factory()->for($old))->for(Song::factory()->create(['title' => 'Sweet Home Chicago', 'artist' => 'Blues Brothers']))->create();

    $laptop = visit('/jams')->resize(1440, 900)->assertSee('Soul night')
        ->type('input[placeholder="Find a jam, set or song"]', 'blues')
        ->assertSee('2 jams match “blues”: 1 coming up, 1 finished.')
        ->assertSee('song: Sweet Home Chicago (Blues Brothers)')
        ->assertDontSee('Soul night');
    expect($laptop->script('[...document.querySelectorAll(\'section[aria-label="Calendar"] tbody button\')].map((day) => day.getAttribute("aria-label").split(",")[0])'))->toBe(['Blues night']);

    visit('/jams?q=chicago')->on()->mobile()
        ->assertSee('1 jam matches “chicago”: 1 finished.')
        ->assertSee('Friday jam')
        ->assertDontSee('Blues night')
        ->assertNoJavaScriptErrors();
});
