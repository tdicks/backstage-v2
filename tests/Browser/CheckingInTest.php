<?php

use App\Models\Attendance;
use App\Models\Jam;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\Song;
use App\Models\User;

it("checks you in with I'm here, and shows who's here and who isn't yet", function (): void {
    $jam = Jam::factory()->inSession()->create(['name' => 'Friday jam', 'start_time' => '20:00']);
    $sam = User::factory()->create();
    $sam->person->update(['name' => 'Sam']);
    $marcus = User::factory()->create();
    $marcus->person->update(['name' => 'Marcus']);
    Attendance::factory()->create(['jam_id' => $jam->id, 'person_id' => $marcus->person->id]);
    $song = SetSong::factory()->for(Set::factory()->for($jam)->create(['name' => "Priya's set"]))
        ->create(['song_id' => Song::factory()->create(['title' => 'Valerie', 'artist' => 'Amy Winehouse'])->id]);
    Slot::factory()->for($song)->forPart('keys')->takenBy($marcus->person)->create();
    $this->actingAs($sam);

    visit("/jams/{$jam->id}")
        ->on()->mobile()
        ->assertSee('Are you here?')
        ->assertSee('Not here yet')
        ->click('button:text-is("I’m here")')
        ->assertSee('You’re checked in at Friday jam')
        ->assertSee('You’re here ·')
        ->click('button:has-text("Just you so far")')
        ->assertSee('Coming, not here yet · 1')
        ->screenshot(filename: 'checking-in')
        ->assertNoJavaScriptErrors();

    expect(Attendance::query()->where('person_id', $sam->person->id)->sole()->checked_in_at)->not->toBeNull();
});

it('checks you in from Home on the day', function (): void {
    $jam = Jam::factory()->inSession()->create(['name' => 'Friday jam', 'starts_on' => today()]);
    $sam = User::factory()->create();
    Attendance::factory()->create(['jam_id' => $jam->id, 'person_id' => $sam->person->id]);
    $this->actingAs($sam);

    visit('/')
        ->on()->mobile()
        ->assertSee('Tonight')
        ->click('button:text-is("I’m here")')
        ->assertSee('You’re checked in at Friday jam')
        ->assertSee('✓ You’re here')
        ->assertNoJavaScriptErrors();
});

it('lets the host check people in and out with the buttons, while names open cards (agreed 2026-12-27)', function (): void {
    $jam = Jam::factory()->inSession()->create(['name' => 'Friday jam', 'start_time' => '20:00']);
    $host = User::factory()->admin()->create();
    $marcus = User::factory()->create();
    $marcus->person->update(['name' => 'Marcus']);
    Attendance::factory()->create(['jam_id' => $jam->id, 'person_id' => $marcus->person->id]);
    $this->actingAs($host);

    $page = visit("/jams/{$jam->id}")
        ->on()->mobile()
        ->click('button:has-text("Nobody")')
        ->assertSee('Coming, not here yet · 1')
        ->assertPresent("a[href='/people/{$marcus->person->id}']")
        ->click('button:text-is("+ Check someone in")')
        ->click('[aria-label="Check Marcus in"]')
        ->assertSee('Checked Marcus in')
        ->assertSee('Here · 1');

    expect(Attendance::query()->where('person_id', $marcus->person->id)->sole()->checked_in_at)->not->toBeNull();

    $page->click('button:text-is("− Check someone out")')
        ->click('[aria-label="Check Marcus out"]')
        ->assertSee('Took Marcus off')
        ->assertSee('Coming, not here yet · 1')
        ->assertNoJavaScriptErrors();

    expect(Attendance::query()->where('person_id', $marcus->person->id)->sole()->checked_in_at)->toBeNull();
});

it('lets a member write in a guest, and shows the host who did on the guest card (agreed 2026-12-27)', function (): void {
    $jam = Jam::factory()->inSession()->create(['name' => 'Friday jam', 'start_time' => '20:00']);
    $sam = User::factory()->create();
    $sam->person->update(['name' => 'Sam']);
    Attendance::factory()->create(['jam_id' => $jam->id, 'person_id' => $sam->person->id, 'checked_in_at' => now()]);
    $this->actingAs($sam);

    visit("/jams/{$jam->id}")
        ->on()->mobile()
        ->click('button:has-text("Just you so far")')
        ->assertDontSee('+ Check someone in')
        ->click('button:text-is("+ Write in a guest")')
        ->type('input[placeholder="Their name"]', 'Alex Rivera')
        ->click('button:text-is("Check Alex Rivera in")')
        ->assertSee('Wrote Alex Rivera in')
        ->screenshot(filename: 'member-writes-in-guest')
        ->assertNoJavaScriptErrors();

    $alex = Attendance::query()->where('jam_id', $jam->id)->whereNot('person_id', $sam->person->id)->sole();
    expect($alex->written_in_by_person_id)->toBe($sam->person->id);

    $this->actingAs(User::factory()->admin()->create());
    visit("/people/{$alex->person_id}")
        ->on()->mobile()
        ->assertSee('Here at Friday jam')
        ->assertSee('written in by Sam')
        ->screenshot(filename: 'guest-card-written-in-by')
        ->assertNoJavaScriptErrors();
});
