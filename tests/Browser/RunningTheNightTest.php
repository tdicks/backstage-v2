<?php

use App\Models\Attendance;
use App\Models\Jam;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\Song;
use App\Models\User;

/**
 * Tonight's jam: Heavy hour (Enter Sandman, Paranoid with Jo on drums) then Priya's set (Valerie).
 *
 * @return array{jam: Jam, heavy: Set, paranoid: SetSong}
 */
function liveJam(): array
{
    $jam = Jam::factory()->inSession()->create(['name' => 'Friday jam', 'start_time' => '20:00']);
    $sam = User::factory()->create();
    $sam->person->update(['name' => 'Sam']);
    $jo = User::factory()->create();
    $jo->person->update(['name' => 'Jo']);
    $priya = User::factory()->create();
    $priya->person->update(['name' => 'Priya']);
    $heavy = Set::factory()->for($jam)->create(['name' => 'Heavy hour', 'position' => 1, 'owner_person_id' => $sam->person->id]);
    $theirs = Set::factory()->for($jam)->create(['name' => "Priya's set", 'position' => 2, 'owner_person_id' => $priya->person->id]);
    SetSong::factory()->for($heavy)->create(['position' => 1, 'song_id' => Song::factory()->create(['title' => 'Enter Sandman', 'artist' => 'Metallica'])->id]);
    $paranoid = SetSong::factory()->for($heavy)->create(['position' => 2, 'song_id' => Song::factory()->create(['title' => 'Paranoid', 'artist' => 'Black Sabbath'])->id]);
    Slot::factory()->for($paranoid)->forPart('drums')->create(['person_id' => $jo->person->id]);
    SetSong::factory()->for($theirs)->create(['position' => 1, 'song_id' => Song::factory()->create(['title' => 'Valerie', 'artist' => 'Amy Winehouse'])->id]);

    $jam->forceFill(['on_stage_set_id' => $heavy->id])->save();

    return ['jam' => $jam, 'heavy' => $heavy, 'paranoid' => $paranoid];
}

it('runs the night from the Now strip: Next song, Undo, and the running order', function (): void {
    ['jam' => $jam, 'paranoid' => $paranoid] = liveJam();
    $this->actingAs(User::factory()->admin()->create());

    visit("/jams/{$jam->id}")
        ->on()->mobile()
        ->assertSee('Now · Heavy hour')
        ->assertSee('Enter Sandman')
        ->click('button:text-is("Next song →")')
        ->assertSee('Enter Sandman played · Paranoid is on')
        ->assertSee('Jo on drums')
        ->assertVisible('a[aria-label="Lyrics for Paranoid"]')
        ->assertVisible('a[aria-label="Tab for Paranoid"]')
        ->screenshot(filename: 'now-strip')
        ->click('button[aria-label="Running order"]')
        ->assertVisible('[role="dialog"][aria-label="Running order"]')
        ->click('button[aria-label="Priya\'s set: who\'s on"]')
        ->click('button:text-is("Put on now")')
        ->assertSee("Priya's set is on now")
        ->assertSee('Now · Priya\'s set')
        ->screenshot(filename: 'running-order')
        ->assertNoJavaScriptErrors();

    expect($paranoid->fresh()->played_at)->toBeNull();
});

it('shows the strip beside the sheet on a wide screen', function (): void {
    ['jam' => $jam] = liveJam();
    $this->actingAs(User::factory()->admin()->create());

    visit("/jams/{$jam->id}")
        ->assertSee('Now · Heavy hour')
        ->assertVisible('ol[aria-label="Coming up"]')
        ->screenshot(filename: 'now-strip-wide')
        ->assertNoJavaScriptErrors();
});

it('keeps the Live badge at the top of the page, scrolling with it, moving on only in the running order', function (): void {
    liveJam();
    $this->actingAs(User::factory()->admin()->create());

    $page = visit('/songbook')->on()->mobile()
        ->assertVisible('.stays-put-live button[aria-label^="Live: Enter Sandman"]')
        ->assertNotPresent('.stays-put-live button:text-is("Next →")');

    expect($page->script('getComputedStyle(document.querySelector(".stays-put-live")).position'))->toBe('absolute');

    $page->click('.stays-put-live button[aria-label^="Live:"]')
        ->click('[role="dialog"] button:text-is("Next song →")')
        ->assertSee('Enter Sandman played · Paranoid is on')
        ->assertNoJavaScriptErrors();

    // Undo sits at the bottom of the screen while the view is open, clear of its buttons.
    $gapBelowToast = $page->script('window.innerHeight - document.querySelector(".stays-put-toast").getBoundingClientRect().bottom');
    expect($gapBelowToast)->toBeLessThan(48);
});

it('hides the Live badge on the jam page while the strip shows, and opens the view from the strip', function (): void {
    ['jam' => $jam] = liveJam();
    $this->actingAs(User::factory()->admin()->create());

    $page = visit("/jams/{$jam->id}")
        ->on()->mobile()
        ->assertSee('Now · Heavy hour')
        ->assertMissing('.stays-put-live button[aria-label^="Live:"]');

    $page->click('section[aria-label="Now"] button[aria-label="Open the running order"]')
        ->assertVisible('[role="dialog"][aria-label="Running order"]')
        ->assertNoJavaScriptErrors();
});

it('puts the Live badge at the top right of every place, with the page\'s own corner controls moved left of it', function (): void {
    ['jam' => $jam] = liveJam();
    $this->actingAs(User::factory()->admin()->create());
    $priyas = $jam->sets()->where('name', "Priya's set")->firstOrFail();

    foreach (['/' => 'home', '/jams' => 'jams', '/sets' => 'sets', '/songbook' => 'songbook', '/you' => 'you'] as $path => $name) {
        visit($path)->on()->mobile()
            ->assertVisible('.stays-put-live button[aria-label^="Live:"]')
            ->screenshot(filename: "live-badge-{$name}")
            ->assertNoJavaScriptErrors();
    }

    $page = visit("/sets/{$priyas->id}")->on()->mobile()
        ->assertVisible('button[aria-label^="Edit"]')
        ->screenshot(filename: 'live-badge-set');

    $gap = $page->script(<<<'JS'
        (async () => {
            const gap = () => document.querySelector('.stays-put-live button').getBoundingClientRect().left
                - document.querySelector('button[aria-label^="Edit"]').getBoundingClientRect().right;
            // The badge's room is measured after it renders; give it a moment to settle.
            for (let tries = 0; tries < 40 && gap() < 0; tries++) {
                await new Promise((resolve) => setTimeout(resolve, 50));
            }
            return gap();
        })()
        JS);
    expect($gap)->toBeGreaterThanOrEqual(0);
});

it('jumps to a set from the full-screen running order, closing it, with the set clear of the pinned bar', function (): void {
    ['jam' => $jam] = liveJam();
    $this->actingAs(User::factory()->admin()->create());
    $priyasId = $jam->sets()->where('name', "Priya's set")->value('id');

    $page = visit("/jams/{$jam->id}")
        ->on()->mobile()
        ->click('button[aria-label="Running order"]')
        ->assertVisible('[role="dialog"][aria-label="Running order"]')
        ->click('button[aria-label="Priya\'s set: who\'s on"]')
        ->assertSee('Valerie')
        ->screenshot(filename: 'who-is-on')
        ->click('button:text-is("Go to Priya\'s set")')
        ->assertNotPresent('[role="dialog"]')
        ->wait(0.5);

    $onScreen = <<<'JS'
        (selector) => [...document.querySelectorAll(selector)].some((element) => {
            const box = element.getBoundingClientRect();
            return box.height > 0 && box.top >= 0 && box.top < window.innerHeight;
        })
        JS;

    expect($page->script("({$onScreen})('#set-{$priyasId}')"))->toBeTrue();

    $page->screenshot(filename: 'jump-to-set')->assertNoJavaScriptErrors();
});

it('shows the Live pill on every page while a jam is on, opening the running order full screen until back', function (): void {
    ['jam' => $jam] = liveJam();
    $this->actingAs(User::factory()->admin()->create());

    visit('/songbook')
        ->on()->mobile()
        ->assertVisible('.stays-put-live button[aria-label^="Live: Enter Sandman · Heavy hour"]')
        ->screenshot(filename: 'live-pill')
        ->click('.stays-put-live button[aria-label^="Live:"]')
        ->assertVisible('[role="dialog"][aria-label="Running order"]')
        ->assertSee('Friday jam · on now')
        ->assertSee('Next song →')
        ->screenshot(filename: 'running-order-full-screen')
        ->back()
        ->assertNotPresent('[role="dialog"]')
        ->assertPathIs('/songbook')
        ->assertNoJavaScriptErrors();
});

it('shows estimated times, who is here and an aimed time in the running order', function (): void {
    ['jam' => $jam] = liveJam();
    $jam->update(['end_time' => '23:00']);
    $sam = Person::query()->where('name', 'Sam')->sole();
    $priya = Person::query()->where('name', 'Priya')->sole();
    foreach ([$sam, $priya] as $person) {
        Attendance::factory()->for($jam)->for($person)->create(['checked_in_at' => now()]);
    }
    $this->actingAs(User::factory()->admin()->create());

    $page = visit("/jams/{$jam->id}")
        ->on()->mobile()
        ->assertSee('Running order · times are estimates')
        ->click('button[aria-label="Running order"]')
        // Heavy hour is on; Priya has checked in for hers.
        ->assertSee('left')
        ->assertSee('Ready')
        ->assertSee('Finishes about')
        ->click('button[aria-label="Priya\'s set: who\'s on"]')
        ->select('[role="group"][aria-label="Priya\'s set"] select[aria-label="Aim at, hour"]', '22')
        ->select('[role="group"][aria-label="Priya\'s set"] select[aria-label="Aim at, minutes"]', '30')
        ->click('[role="group"][aria-label="Priya\'s set"] button:text-is("Save")')
        ->assertSee("Aimed Priya's set at 22:30")
        ->assertSee('aim 22:30')
        ->screenshot(filename: 'running-order-times')
        ->assertNoJavaScriptErrors();

    expect($jam->sets()->where('name', "Priya's set")->value('aimed_at'))->toStartWith('22:30');
});

it('starts the night with nothing on, until the host starts the first set', function (): void {
    ['jam' => $jam] = liveJam();
    $jam->forceFill(['on_stage_set_id' => null])->save();
    $this->actingAs(User::factory()->admin()->create());

    visit("/jams/{$jam->id}")
        ->on()->mobile()
        ->assertSee('Nothing on yet')
        ->assertSee('Up first')
        ->screenshot(filename: 'nothing-on')
        ->click('button:text-is("Start Heavy hour →")')
        ->assertSee('Heavy hour is on')
        ->assertSee('Now · Heavy hour')
        ->assertSee('Enter Sandman')
        ->assertNoJavaScriptErrors();

    expect($jam->fresh()->on_stage_set_id)->not->toBeNull();
});

it('puts on a free jam, names it, and starts the next set from it', function (): void {
    ['jam' => $jam] = liveJam();
    $jam->forceFill(['on_stage_set_id' => null])->save();
    $this->actingAs(User::factory()->admin()->create());

    $page = visit("/jams/{$jam->id}")
        ->on()->mobile()
        ->assertSee('Nothing on yet')
        ->click('section[aria-label="Now"] button:text-is("Free jam")')
        ->assertSee('Free jam is on')
        ->assertSee('since')
        ->click('button:text-is("Rename")')
        ->type('input[aria-label="Name"]', 'Birthday song for Jo')
        ->click('button:text-is("Save")')
        ->assertSee('Named it Birthday song for Jo')
        ->screenshot(filename: 'free-jam');

    expect($jam->fresh()->free_jam_name)->toBe('Birthday song for Jo');

    $page->click('button:text-is("Start Heavy hour →")')
        ->assertSee('Now · Heavy hour')
        ->assertNoJavaScriptErrors();

    expect($jam->fresh()->free_jam_started_at)->toBeNull();
});

it('shows the full-screen running order in two columns on a wide screen', function (): void {
    ['jam' => $jam] = liveJam();
    $this->actingAs(User::factory()->admin()->create());

    visit("/jams/{$jam->id}?live={$jam->id}")
        ->assertVisible('[role="dialog"][aria-label="Running order"]')
        ->assertSee('Still to come')
        ->screenshot(filename: 'running-order-wide')
        ->assertNoJavaScriptErrors();
});
