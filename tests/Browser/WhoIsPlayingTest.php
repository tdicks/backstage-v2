<?php

use App\Models\Jam;
use App\Models\Part;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\Song;
use App\Models\User;

it("lets a set owner ask a member to play a part, and the member say they're in", function (): void {
    $sam = User::factory()->create();
    $sam->person->update(['name' => 'Sam']);
    $jo = User::factory()->create();
    $jo->person->update(['name' => 'Jo']);
    $jo->person->parts()->attach(Part::query()->where('key', 'bass')->sole());
    $jam = Jam::factory()->create(['name' => 'Friday jam']);
    $set = Set::factory()->for($jam)->create(['owner_person_id' => $sam->person->id, 'name' => "Sam's set"]);
    $song = SetSong::factory()->for($set)->for(Song::factory()->create(['title' => 'Valerie']))->create();
    $bass = Slot::factory()->for($song)->forPart('bass')->create(['person_id' => null]);

    $this->actingAs($sam);
    visit("/jams/{$jam->id}")
        ->click("[aria-label=\"Who's playing bass on Valerie?\"]")
        ->click('[aria-label="Jo, Plays bass"]')
        ->click('Ask Jo')
        ->assertSee('Asked Jo to play bass on Valerie')
        ->assertSee('Asked Jo')
        ->screenshot(filename: 'asked-jo')
        ->assertNoJavaScriptErrors();

    $this->actingAs($jo);
    visit("/jams/{$jam->id}")
        ->assertSee('Sam asked you')
        ->click("I'm in")
        ->assertSee("You're on bass for Valerie")
        ->assertNoJavaScriptErrors();

    expect($bass->fresh()->person_id)->toBe($jo->person->id);
});

it('keeps the part you tap in place when a line further up closes', function (): void {
    $sam = User::factory()->create();
    $jam = Jam::factory()->create(['name' => 'Friday jam']);
    $set = Set::factory()->for($jam)->create(['owner_person_id' => $sam->person->id, 'name' => "Sam's set"]);
    foreach (range(1, 8) as $number) {
        $song = SetSong::factory()->for($set)->for(Song::factory()->create(['title' => "Song {$number}"]))->create(['position' => $number]);
        Slot::factory()->for($song)->forPart('bass')->create(['person_id' => null]);
        Slot::factory()->for($song)->forPart('drums')->create(['person_id' => null]);
    }

    $this->actingAs($sam);
    $page = visit("/jams/{$jam->id}")
        ->on()->mobile()
        ->click("[aria-label=\"Who's playing bass on Song 1?\"]")
        ->assertSee("Who's playing bass?")
        ->assertMissing('[aria-busy="true"]');

    // Measure only once the open line has settled, so nothing above moves before the tap.
    $settled = 'new Promise((done) => { let last = -1, still = 0; const check = () => { const height = document.body.scrollHeight; still = height === last ? still + 1 : 0; last = height; still >= 3 ? done(height) : setTimeout(check, 100); }; check(); })';
    $page->script($settled);

    // Safari on iPhone has no scroll anchoring, which hides the jump in Chromium.
    $page->script("document.documentElement.style.overflowAnchor = 'none'; document.body.style.overflowAnchor = 'none'");
    $lower = "[aria-label=\"Who's playing drums on Song 6?\"]";
    $page->script("document.querySelector('[aria-label=\"Who\\'s playing drums on Song 6?\"]').scrollIntoView({ block: 'center' })");
    $page->script($settled);
    $before = $page->script("Math.round(document.querySelector('[aria-label=\"Who\\'s playing drums on Song 6?\"]').getBoundingClientRect().top)");

    $page->click($lower)
        ->assertSee("Who's playing drums?")
        ->assertNoJavaScriptErrors();

    $after = $page->script("Math.round(document.querySelector('[aria-label=\"Who\\'s playing drums on Song 6?\"]').getBoundingClientRect().top)");
    expect(abs($after - $before))->toBeLessThan(4);
});
