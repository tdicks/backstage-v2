<?php

use App\Models\Jam;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\Song;
use App\Models\User;

it("lists your sets and opens one on the jam's sheet", function (): void {
    $user = User::factory()->create();
    $priya = Person::factory()->create(['name' => 'Priya']);
    $jam = Jam::factory()->inSession()->create(['name' => 'Friday jam']);
    $priyas = Set::factory()->for($jam)->create(['name' => "Priya's set", 'owner_person_id' => $priya->id, 'position' => 1]);
    $valerie = SetSong::factory()->for($priyas)->create(['song_id' => Song::factory()->create(['title' => 'Valerie'])->id]);
    Slot::factory()->for($valerie)->forPart('bass')->create(['person_id' => $user->person->id]);
    $funk = Set::factory()->for($jam)->create(['name' => 'Funk hour', 'owner_person_id' => $user->person->id, 'position' => 2]);
    $superstition = SetSong::factory()->for($funk)->create(['song_id' => Song::factory()->create(['title' => 'Superstition'])->id]);
    Slot::factory()->for($superstition)->forPart('drums')->create();
    $this->actingAs($user);

    visit('/my-sets')
        ->on()->mobile()
        ->assertPathIs('/sets')
        ->assertSee('Tonight · Friday jam')
        ->assertSee('Your set')
        ->assertSee('You’re on 1 song')
        ->screenshot(filename: 'sets')
        ->click('a[aria-label="Funk hour, Friday jam"]')
        ->assertPathIs("/sets/{$funk->id}")
        ->assertSee('Superstition')
        ->assertSee('Sets')
        ->assertNoJavaScriptErrors();
});

it('plans a set, puts it on a jam, and takes it back off with Undo', function (): void {
    $user = User::factory()->create();
    $jam = Jam::factory()->create(['name' => 'Friday jam', 'starts_on' => now()->addWeek()->toDateString()]);
    $set = Set::factory()->planned()->create(['name' => 'Soul corner', 'owner_person_id' => $user->person->id]);
    SetSong::factory()->for($set)->create(['song_id' => Song::factory()->create(['title' => 'Respect'])->id]);
    $this->actingAs($user);

    $page = visit('/sets?filter=planned')
        ->on()->mobile()
        ->assertSee('Not scheduled yet')
        ->click('a[aria-label="Soul corner, planned"]')
        ->assertPathIs("/sets/{$set->id}")
        ->assertSee('Only you can see this set until scheduled')
        ->assertSee('Respect')
        ->click('[aria-label="Set options"]')
        ->click('button:has-text("Which jam is this set for?")')
        ->screenshot(filename: 'planned-set')
        ->click('ul[aria-label="Schedule for a jam"] li:first-child > button')
        ->assertSee('Schedule Soul corner for Friday jam?')
        ->click('ul[aria-label="Schedule for a jam"] button:text-is("Schedule")')
        ->assertSee('Scheduled Soul corner for Friday jam')
        ->assertPathIs("/sets/{$set->id}")
        ->assertSee('Sign-ups open')
        ->assertSee('Respect');

    expect($set->fresh()->jam_id)->toBe($jam->id);

    $page->click('button:text-is("Undo"):visible')
        ->assertPathIs("/sets/{$set->id}")
        ->assertSee('Not scheduled yet')
        ->assertNoJavaScriptErrors();

    expect($set->fresh()->jam_id)->toBeNull();
});

it('opens a set on a jam on its own page, and goes back to the jam', function (): void {
    $user = User::factory()->create();
    $jam = Jam::factory()->create(['name' => 'Friday jam', 'starts_on' => now()->addWeek()->toDateString()]);
    Set::factory()->for($jam)->create(['name' => 'Openers', 'owner_person_id' => Person::factory()->create(['name' => 'Priya'])->id, 'position' => 1]);
    $set = Set::factory()->for($jam)->create(['name' => 'Soul corner', 'owner_person_id' => $user->person->id, 'position' => 2, 'description' => 'Soul and funk, nothing too fast.']);
    $respect = SetSong::factory()->for($set)->create(['song_id' => Song::factory()->create(['title' => 'Respect', 'artist' => 'Aretha Franklin'])->id]);
    Slot::factory()->for($respect)->forPart('bass')->create();
    Slot::factory()->for($respect)->forPart('vocals')->create(['person_id' => $user->person->id]);
    $this->actingAs($user);

    visit("/jams/{$jam->id}")
        ->on()->mobile()
        ->assertSee('Openers')
        ->screenshot(filename: 'jam-open-set')
        ->click('a[aria-label="Manage Soul corner"]')
        ->assertPathIs("/sets/{$set->id}")
        ->assertSee('Sign-ups open')
        // No place for members: the order is the host's and admins' (user decision 2027-01-01).
        ->assertDontSee('2nd up')
        ->assertSee('Soul and funk, nothing too fast.')
        ->assertSee('1 song · 1 open part')
        ->assertDontSee('Openers')
        ->screenshot(filename: 'set-page')
        ->click('button:text-is("Friday jam")')
        ->assertPathIs("/jams/{$jam->id}")
        ->assertSee('Openers')
        ->assertNoJavaScriptErrors();
});

it("keeps a set's songs on its page: tapping anywhere on the Sets card opens it", function (): void {
    $user = User::factory()->create();
    $priya = Person::factory()->create(['name' => 'Priya']);
    $jam = Jam::factory()->create(['name' => 'Friday jam', 'starts_on' => now()->addWeek()->toDateString()]);
    $priyas = Set::factory()->for($jam)->create(['name' => "Priya's set", 'owner_person_id' => $priya->id]);
    $valerie = SetSong::factory()->for($priyas)->create(['song_id' => Song::factory()->create(['title' => 'Valerie'])->id]);
    Slot::factory()->for($valerie)->forPart('bass')->create(['person_id' => $user->person->id]);
    Slot::factory()->for($valerie)->forPart('drums')->create();
    $planned = Set::factory()->planned()->create(['name' => 'Soul corner', 'owner_person_id' => $user->person->id]);
    SetSong::factory()->for($planned)->create(['song_id' => Song::factory()->create(['title' => 'Respect'])->id]);
    $this->actingAs($user);

    visit('/sets')
        ->on()->mobile()
        ->assertSee('You’re on 1 song')
        ->assertDontSee('Valerie')
        ->click('article[aria-label="Soul corner"]')
        ->assertPathIs("/sets/{$planned->id}")
        ->assertSee('Respect')
        ->assertNoJavaScriptErrors();
});

it('finds sets by name and songs by title, each opening its set', function (): void {
    $user = User::factory()->create();
    $jam = Jam::factory()->create(['name' => 'Friday jam', 'starts_on' => now()->addWeek()->toDateString()]);
    $soul = Set::factory()->for($jam)->create(['name' => 'Soul corner', 'owner_person_id' => Person::factory()->create(['name' => 'Jo'])->id]);
    $funk = Set::factory()->for($jam)->create(['name' => 'Funk hour', 'owner_person_id' => $user->person->id]);
    $soulMan = SetSong::factory()->for($funk)->create(['song_id' => Song::factory()->create(['title' => 'Soul Man', 'artist' => 'Sam & Dave'])->id]);
    Slot::factory()->for($soulMan)->forPart('bass')->create(['person_id' => $user->person->id]);
    $this->actingAs($user);

    visit('/sets?filter=everyone')
        ->on()->mobile()
        ->type('input[placeholder="Find a set or a song"]', 'soul')
        ->assertPresent('ul[aria-label="Sets found"] a[aria-label="Soul corner"]')
        ->assertPresent('ul[aria-label="Songs found"] a[aria-label="Soul Man on Funk hour"]')
        ->assertSee('✓ You: bass')
        ->screenshot(filename: 'sets-search')
        ->click('a[aria-label="Soul Man on Funk hour"]')
        ->assertPathIs("/sets/{$funk->id}")
        ->assertNoJavaScriptErrors();

    expect($soul->exists)->toBeTrue();
});

it('lays Sets out in two columns on a laptop, each set showing its first songs and their free parts, and keeps the phone cards folded (agreed 2026-12-30, board S2)', function (): void {
    $me = User::factory()->create();
    $jam = Jam::factory()->create(['name' => 'Friday jam', 'starts_on' => today()->addWeek()]);
    $set = Set::factory()->for($jam)->create(['name' => 'Heavy hour', 'owner_person_id' => $me->person->id]);
    foreach (['Paranoid', 'Iron Man', 'War Pigs', 'Black Dog'] as $title) {
        SetSong::factory()->for($set)->for(Song::factory()->create(['title' => $title]))->create();
    }
    Set::factory()->for($jam)->create(['name' => 'Early doors', 'owner_person_id' => $me->person->id]);
    $this->actingAs($me);
    $where = <<<'JS'
        (() => {
            const find = document.querySelector('input[placeholder="Find a set or a song"]').getBoundingClientRect();
            const cards = [...document.querySelectorAll('article')].map((card) => card.getBoundingClientRect());
            const songs = document.querySelector('ul[aria-label="Songs on Heavy hour"]');
            return {
                besideFind: cards[0].left > find.right,
                oneColumn: cards[1].top > cards[0].bottom,
                songsShown: songs !== null && songs.getBoundingClientRect().height > 0 ? songs.children.length : 0,
            };
        })()
        JS;

    $laptop = visit('/sets')->resize(1440, 900)->assertSee('Early doors');
    expect($laptop->script($where))->toBe(['besideFind' => true, 'oneColumn' => true, 'songsShown' => 3])
        ->and($laptop->script('document.body.innerText.includes("1 more")'))->toBeTrue();

    $phone = visit('/sets')->on()->mobile()->assertSee('Early doors');
    expect($phone->script($where))->toBe(['besideFind' => false, 'oneColumn' => true, 'songsShown' => 0]);
    $phone->assertNoJavaScriptErrors();
});

it('signs you up and takes your name off from the notes on a Sets card in two taps, with Undo, as on the set page, the facts counting each change, and opens the set from "more" (agreed 2026-12-30, two taps 2027-01-01)', function (): void {
    $me = User::factory()->create();
    $priya = Person::factory()->create(['name' => 'Priya']);
    $jam = Jam::factory()->create(['name' => 'Friday jam', 'starts_on' => today()->addWeek()]);
    $set = Set::factory()->for($jam)->create(['name' => 'Soul corner', 'owner_person_id' => $priya->id]);
    $valerie = SetSong::factory()->for($set)->for(Song::factory()->create(['title' => 'Valerie']))->create(['position' => 1]);
    $drums = Slot::factory()->for($valerie)->forPart('drums')->free()->create(['position' => 1]);
    $bass = Slot::factory()->for($valerie)->forPart('bass')->create(['person_id' => $me->person->id, 'position' => 2]);
    foreach (['Respect', 'Hey Ya!', 'Rehab'] as $position => $title) {
        SetSong::factory()->for($set)->for(Song::factory()->create(['title' => $title]))->create(['position' => $position + 2]);
    }
    $this->actingAs($me);

    visit('/sets')->resize(1440, 900)->click('a:has-text("1 more")')->assertPathIs("/sets/{$set->id}");

    $page = visit('/sets')->resize(1440, 900)->assertSee('Soul corner')->assertSee('1 open part')->assertSee('You’re on 1 song');
    $page->click('button[aria-label="Sign up for drums on Valerie"]')
        ->assertSee('Drums on Valerie is free')
        ->assertVisible('button[aria-label="I’m interested in drums on Valerie"]');
    $page->screenshot(filename: 'sets-card-tray');
    $page->click('button[aria-label="Take drums on Valerie"]')
        ->assertVisible('button[aria-label="Take your name off drums on Valerie"]')
        ->assertSee("You're on drums for Valerie")
        ->assertSee('2 of 2 taken')
        ->assertSee('Full'); // the card's facts count the press straight away
    expect($drums->fresh()->person_id)->toBe($me->person->id);

    $page->click('button:text-is("Undo"):visible')
        ->assertVisible('button[aria-label="Sign up for drums on Valerie"]');
    expect($drums->fresh()->person_id)->toBeNull();

    $page->click('button[aria-label="Take your name off bass on Valerie"]')
        ->assertSee("You're on bass for Valerie")
        ->click('button[aria-label="Take my name off bass on Valerie"]')
        ->assertVisible('button[aria-label="Sign up for bass on Valerie"]')
        ->assertSee('Removed you from bass on Valerie')
        ->assertSee('2 open parts')
        ->assertDontSee('You’re on 1 song');
    expect($bass->fresh()->person_id)->toBeNull();
    $page->assertNoJavaScriptErrors();
});

it('puts a set’s place tonight on its own line on its page, so a long one never squeezes the jam and date (user decision 2026-12-31)', function (): void {
    $host = User::factory()->admin()->create();
    $jam = Jam::factory()->create(['name' => 'NYE Jam', 'starts_on' => today()->toDateString()]);
    $set = Set::factory()->for($jam)->create(['name' => 'Metal hour', 'owner_person_id' => $host->person->id, 'position' => 1]);
    Slot::factory()->for(SetSong::factory()->for($set)->for(Song::factory()->create(['title' => 'Paranoid']))->create())->forPart('bass')->create();
    $this->actingAs($host);
    $layout = <<<'JS'
        (() => {
            const about = document.querySelector('section[aria-label="About Metal hour"]');
            const jam = about.querySelector('a[href^="/jams/"]').getBoundingClientRect();
            const place = [...about.querySelectorAll('span')].filter((node) => node.textContent.includes('1st up')).pop().getBoundingClientRect();
            return { jamOneLine: jam.height < 32, placeUnder: place.top >= jam.bottom };
        })()
        JS;

    $page = visit("/sets/{$set->id}")->on()->mobile()->assertSee('if we start on time');
    expect($page->script($layout))->toBe(['jamOneLine' => true, 'placeUnder' => true]);
    $page->assertNoJavaScriptErrors();
});
