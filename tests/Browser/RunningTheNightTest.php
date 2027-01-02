<?php

use App\Enums\JamStatus;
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

it('runs the night from the run sheet: the big tick, Undo, and putting a set on now', function (): void {
    ['jam' => $jam, 'heavy' => $heavy] = liveJam();
    $this->actingAs(User::factory()->admin()->create());

    visit("/jams/{$jam->id}")
        ->on()->mobile()
        ->assertVisible('section[aria-label="Now"]:has-text("Heavy hour")')
        ->assertNotPresent('button:text-is("Next song →")')
        ->assertNotPresent('[aria-label="Tick off Paranoid"]')
        ->click('section[aria-label="Now"] button[aria-label="Run sheet"]')
        ->assertVisible('[role="dialog"][aria-label="Run sheet"]')
        ->click('[role="dialog"] button:text-is("✓ Enter Sandman played")')
        ->assertSee('Enter Sandman ticked off as played')
        ->assertSee('✓ Paranoid played')
        ->assertSee('Jo drums')
        ->assertVisible('[role="dialog"] a[aria-label="Lyrics for Paranoid"]')
        ->screenshot(filename: 'run-sheet')
        ->click('[role="dialog"] ol[aria-label="Running order"] button[aria-label="Priya\'s set"]')
        ->click('button:text-is("Put on now")')
        ->assertSee("Priya's set is on now")
        ->assertVisible('[role="dialog"] section[aria-label="On stage: Priya\'s set"]')
        ->screenshot(filename: 'run-sheet-put-on')
        ->assertNoJavaScriptErrors();

    expect($heavy->setSongs()->where('position', 1)->value('played_at'))->not->toBeNull();
});

it('shows one line above the sheet on a wide screen, with no column beside it', function (): void {
    ['jam' => $jam] = liveJam();
    $this->actingAs(User::factory()->admin()->create());

    visit("/jams/{$jam->id}")
        ->assertVisible('section[aria-label="Now"]:has-text("Heavy hour")')
        ->assertNotPresent('ol[aria-label="Coming up"]')
        ->screenshot(filename: 'tonight-line-wide')
        ->assertNoJavaScriptErrors();
});

it('keeps the Run sheet badge at the top of the page, scrolling with it, ticking off only in the run sheet', function (): void {
    liveJam();
    $this->actingAs(User::factory()->admin()->create());

    $page = visit('/songbook')->on()->mobile()
        ->assertVisible('.stays-put-live button[aria-label^="Live: Enter Sandman"]')
        ->assertNotPresent('.stays-put-live button:text-is("Next →")');

    expect($page->script('getComputedStyle(document.querySelector(".stays-put-live")).position'))->toBe('absolute');

    $page->click('.stays-put-live button[aria-label^="Live:"]')
        ->click('[role="dialog"] button:text-is("✓ Enter Sandman played")')
        ->assertSee('Enter Sandman ticked off as played')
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
        ->assertVisible('section[aria-label="Now"]:has-text("Heavy hour")')
        ->assertMissing('.stays-put-live button[aria-label^="Live:"]');

    $page->click('section[aria-label="Now"] button[aria-label="Run sheet"]')
        ->assertVisible('[role="dialog"][aria-label="Run sheet"]')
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

it('jumps to a set from the run sheet, closing it, with the set clear of the pinned bar', function (): void {
    ['jam' => $jam] = liveJam();
    $this->actingAs(User::factory()->admin()->create());
    $priyasId = $jam->sets()->where('name', "Priya's set")->value('id');

    $page = visit("/jams/{$jam->id}")
        ->on()->mobile()
        ->click('button[aria-label="Run sheet"]')
        ->assertVisible('[role="dialog"][aria-label="Run sheet"]')
        ->click('[role="dialog"] ol[aria-label="Running order"] button[aria-label="Priya\'s set"]')
        ->assertSee('Valerie')
        ->screenshot(filename: 'run-sheet-unfolded')
        ->click('button[aria-label="Priya\'s set on the sheet"]')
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

it('shows the Run sheet pill on every page while a jam is on, opening the run sheet full screen until back', function (): void {
    ['jam' => $jam] = liveJam();
    $this->actingAs(User::factory()->admin()->create());

    visit('/songbook')
        ->on()->mobile()
        ->assertVisible('.stays-put-live button[aria-label^="Live: Enter Sandman · Heavy hour"]')
        ->screenshot(filename: 'live-pill')
        ->click('.stays-put-live button[aria-label^="Live:"]')
        ->assertVisible('[role="dialog"][aria-label="Run sheet"]')
        ->assertSee('Friday jam · on now')
        ->assertSee('✓ Enter Sandman played')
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
        ->click('section[aria-label="Now"] button[aria-label="Run sheet"]')
        ->assertSee('Times are estimates')
        // Heavy hour is on; Priya has checked in for hers.
        ->assertSee('left')
        ->assertSee('All here')
        ->assertSee('Finishes about')
        ->click('[role="dialog"] ol[aria-label="Running order"] button[aria-label="Priya\'s set"]')
        ->click('[role="group"][aria-label="Priya\'s set: tools"] button:has-text("Aim for")')
        ->select('[role="group"][aria-label="Priya\'s set: tools"] select[aria-label="Aim at, hour"]', '22')
        ->select('[role="group"][aria-label="Priya\'s set: tools"] select[aria-label="Aim at, minutes"]', '30')
        ->click('[role="group"][aria-label="Priya\'s set: tools"] button:text-is("Save")')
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
        ->assertSee('Heavy hour up first')
        ->screenshot(filename: 'nothing-on')
        ->click('section[aria-label="Now"] button[aria-label="Run sheet"]')
        ->assertSee('Up first')
        ->click('[role="dialog"] button:text-is("Start Heavy hour →")')
        ->assertSee('Heavy hour is on')
        ->assertVisible('[role="dialog"] section[aria-label="On stage: Heavy hour"]')
        ->assertSee('✓ Enter Sandman played')
        ->assertNoJavaScriptErrors();

    expect($jam->fresh()->on_stage_set_id)->not->toBeNull();
});

it('puts a free jam straight on from the empty stage, then finishes it (user decision 2027-01-02)', function (): void {
    ['jam' => $jam] = liveJam();
    $jam->forceFill(['on_stage_set_id' => null])->save();
    $this->actingAs(User::factory()->admin()->create());

    visit("/jams/{$jam->id}")
        ->on()->mobile()
        ->assertSee('Nothing on yet')
        ->click('section[aria-label="Now"] button[aria-label="Run sheet"]')
        ->click('[role="dialog"] section[aria-label="Now"] button:text-is("Free jam")')
        ->type('input[placeholder="Free jam"]', 'Birthday band')
        ->type('input[placeholder="Add someone"]', 'Dave')
        ->click('button:text-is("+ Write in “Dave”")')
        ->type('form[aria-label="New free jam"] textarea', 'Cake comes out after')
        ->click('button[aria-label="5 minutes longer"]')
        ->click('button:text-is("Start free jam")')
        ->assertSee('Birthday band is on')
        ->assertVisible('[role="dialog"] section[aria-label="On stage: Birthday band"]')
        ->assertSee('20 min left of 20')
        ->assertSee('Notes · Cake comes out after')
        ->screenshot(filename: 'free-jam')
        ->click('[role="dialog"] section[aria-label="On stage: Birthday band"] button:text-is("Finished")')
        ->assertSee('Birthday band finished')
        ->assertNoJavaScriptErrors();

    $freeJam = Set::query()->where('name', 'Birthday band')->sole();
    expect($freeJam->free_jam_minutes)->toBe(20)
        ->and($freeJam->free_jam_notes)->toBe('Cake comes out after')
        ->and($freeJam->freeJamPlayers->pluck('name')->all())->toBe(['Dave'])
        ->and($freeJam->played_at)->not->toBeNull()
        ->and($jam->fresh()->on_stage_set_id)->toBeNull();
});

it('shows the run sheet in two columns on a wide screen', function (): void {
    ['jam' => $jam] = liveJam();
    $this->actingAs(User::factory()->admin()->create());

    visit("/jams/{$jam->id}?live={$jam->id}")
        ->assertVisible('[role="dialog"][aria-label="Run sheet"]')
        ->assertSee('To play')
        ->screenshot(filename: 'running-order-wide')
        ->assertNoJavaScriptErrors();
});

it('moves a set in the running order from the arrows on its row, without unfolding it (agreed 2026-12-26)', function (): void {
    ['jam' => $jam, 'heavy' => $heavy] = liveJam();
    $third = Set::factory()->for($jam)->create(['name' => 'Late show', 'position' => 3]);
    SetSong::factory()->for($third)->create(['position' => 1]);
    $jam->forceFill(['on_stage_set_id' => null])->save();
    $this->actingAs(User::factory()->admin()->create());

    visit("/jams/{$jam->id}")
        ->on()->mobile()
        ->click('section[aria-label="Now"] button[aria-label="Run sheet"]')
        ->click('button[aria-label="Move Late show up"]')
        ->assertSee('Late show moved to')
        ->click('ol[aria-label="Running order"] button[aria-label="Heavy hour"]')
        ->assertSee('Open parts')
        ->screenshot(filename: 'run-sheet-arrows')
        ->assertNoJavaScriptErrors();

    expect($third->fresh()->running_order)->toBe(2);
});

it('starts a set from the run sheet and adds its songs there, without leaving it (agreed 2026-12-27)', function (): void {
    ['jam' => $jam] = liveJam();
    Song::factory()->create(['title' => 'Ace of Spades', 'artist' => 'Motörhead']);
    $this->actingAs(User::factory()->admin()->create());

    visit("/jams/{$jam->id}")
        ->on()->mobile()
        ->click('section[aria-label="Now"] button[aria-label="Run sheet"]')
        ->click('[role="dialog"] button:text-is("+ Start a new set")')
        ->type('[role="dialog"] input[aria-label="Set name"]', 'Soul corner')
        ->click('[role="dialog"] button:text-is("Start set")')
        ->assertSee('Started Soul corner')
        ->assertVisible('[role="dialog"][aria-label="Run sheet"]')
        ->type('[role="dialog"] section[aria-label="Songs in Soul corner"] input', 'Ace of')
        ->click('[aria-label="Add Ace of Spades by Motörhead"]')
        ->assertSee('Added Ace of Spades')
        ->screenshot(filename: 'run-sheet-new-set')
        ->click('[role="dialog"] section[aria-label="Songs in Soul corner"] button:text-is("Done")')
        ->assertVisible('[role="dialog"] button:text-is("+ Start a new set")')
        ->assertNoJavaScriptErrors();

    $set = Set::query()->where('name', 'Soul corner')->sole();
    expect($set->jam_id)->toBe($jam->id)
        ->and($set->setSongs()->count())->toBe(1);
});

it('manages a song\'s parts from the run sheet, as on the sheet (agreed 2026-12-27)', function (): void {
    ['jam' => $jam] = liveJam();
    $this->actingAs(User::factory()->admin()->create());

    visit("/jams/{$jam->id}")
        ->on()->mobile()
        ->click('section[aria-label="Now"] button[aria-label="Run sheet"]')
        ->click('[role="dialog"] section[aria-label^="On stage"] li:first-child button[aria-label$=": parts"]')
        ->assertVisible('[role="dialog"] section[aria-label^="On stage"] button:text-is("+ Add a part")')
        ->screenshot(filename: 'run-sheet-parts')
        ->assertNoJavaScriptErrors();
});

it('waits for the host to start the jam, asking once its start time has passed (user decision 2026-12-30)', function (): void {
    $jam = Jam::factory()->create(['name' => 'Friday jam', 'starts_on' => today((string) config('app.jam_timezone'))->toDateString(), 'start_time' => '00:00']);
    $this->actingAs(User::factory()->admin()->create());

    visit("/jams/{$jam->id}")
        ->on()->mobile()
        ->assertSee('Not started yet · due at 00:00')
        ->click('button:text-is("Start the jam")')
        ->assertSee('Friday jam is live')
        ->assertVisible('section[aria-label="Now"]')
        ->assertNoJavaScriptErrors();

    expect($jam->fresh()->status)->toBe(JamStatus::InSession);
});

it('opens the run sheet from the jam’s cog on any upcoming jam, to move and skip sets in advance (user decision 2027-01-01)', function (): void {
    $host = User::factory()->create();
    $jam = Jam::factory()->create(['name' => 'Friday jam', 'starts_on' => today()->addWeeks(2)->toDateString(), 'start_time' => '20:00', 'host_person_id' => $host->person->id]);
    $priya = Person::factory()->create(['name' => 'Priya']);
    $rob = User::factory()->create()->person;
    $rob->update(['name' => 'Rob Hale']);
    $kit = Person::factory()->create(['name' => 'Kit']);
    $early = Set::factory()->for($jam)->create(['name' => 'Early doors', 'position' => 1, 'owner_person_id' => $priya->id]);
    $late = Set::factory()->for($jam)->create(['name' => 'Late one', 'position' => 2, 'owner_person_id' => $host->person->id]);
    $valerie = SetSong::factory()->for($early)->create(['position' => 1, 'song_id' => Song::factory()->create(['title' => 'Valerie'])->id]);
    Slot::factory()->for($valerie)->forPart('drums')->create(['person_id' => $rob->id]);
    SetSong::factory()->for($late)->create(['position' => 1]);
    Attendance::factory()->for($jam)->for($host->person)->create();
    Attendance::factory()->for($jam)->for($rob)->notComing()->create();
    Attendance::factory()->for($jam)->for($kit)->create(['status' => 'maybe']);
    $this->actingAs($host);

    $page = visit("/jams/{$jam->id}")->on()->mobile()
        ->assertDontSee('Run sheet')
        ->click('button[aria-label="Jam options"]')
        ->assertSee('Running order and timings · 2 sets')
        ->click('Run sheet')
        ->assertSee('starts at 20:00')
        ->assertSee('Start the jam shows here on the day.')
        ->assertSee('Times if we start on time')
        ->assertDontSee('Start the jam →');
    $page->assertSee('Running a set, hasn’t said · 1')
        ->assertSee('Priya · Early doors')
        ->assertSee('Not going · 1')
        ->assertSee('drums on Valerie')
        ->assertSee('Maybe · 1');
    $page->screenshot(filename: 'run-sheet-planning');
    $page->click('button[aria-label="Move Late one up"]')
        ->assertSee('Late one moved to 1st');
    expect($late->fresh()->running_order)->toBe(1)->and($early->fresh()->running_order)->toBe(2);

    $page->click('[role="dialog"] button[aria-label="Early doors"]')
        ->click('[role="dialog"] button:text-is("Skip")')
        ->assertSee('Skipped Early doors')
        ->assertNoJavaScriptErrors();
    expect($early->fresh()->skipped_at)->not->toBeNull();
});
