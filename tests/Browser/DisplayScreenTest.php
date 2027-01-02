<?php

use App\Enums\JamStatus;
use App\Models\Display;
use App\Models\FreeJamPlayer;
use App\Models\Jam;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\Song;
use App\Models\Venue;

it('shows a jam on its day to a display that never signs in, and Backstage on other days', function (): void {
    $display = Display::factory()->create();
    $jam = Jam::factory()->create(['display_id' => $display->id, 'name' => 'Friday jam', 'starts_on' => today(), 'start_time' => '19:30', 'venue_id' => Venue::factory()->create(['name' => 'The Crown'])->id]);
    $set = Set::factory()->for($jam)->create(['name' => 'Heavy hour', 'owner_person_id' => Person::factory()->create(['name' => 'Sam Reid'])->id]);
    $song = SetSong::factory()->for($set)->create();
    Slot::factory()->for($song)->forPart('vocals')->free()->create();

    visit("/display/{$display->code}")
        ->resize(1280, 720)
        ->assertSee('Friday jam')
        ->assertSee('1 set')
        ->assertSee('1 part still open')
        ->assertSee('Heavy hour')
        ->assertSee('Sam Reid · vocals open')
        ->assertPresent('img[alt="QR code for this jam"]')
        ->assertNoJavaScriptErrors();

    $jam->forceFill(['starts_on' => today()->addWeek()])->save();

    visit("/display/{$display->code}")
        ->resize(1280, 720)
        ->assertSee('Backstage')
        ->assertDontSee('Friday jam')
        ->assertNoJavaScriptErrors();
});

it('says a display whose address was reset has moved', function (): void {
    visit('/display/'.str_repeat('a', 32))
        ->resize(1280, 720)
        ->assertSee('This display has moved')
        ->assertSee('Ask an admin for the new link.');
});

it('shows the song on now, who plays it, and a part to jump on while the jam is live', function (): void {
    $display = Display::factory()->create();
    $jam = Jam::factory()->create(['display_id' => $display->id, 'name' => 'Friday jam', 'starts_on' => today(), 'status' => JamStatus::InSession]);
    $dee = Person::factory()->create(['name' => 'Dee Kaur']);
    $sabbath = Set::factory()->for($jam)->create(['name' => 'Black Sabbath', 'position' => 1, 'owner_person_id' => $dee->id]);
    $paranoid = SetSong::factory()->for($sabbath)->for(Song::factory()->create(['title' => 'Paranoid', 'artist' => 'Black Sabbath']))->create(['position' => 1]);
    Slot::factory()->for($paranoid)->forPart('drums')->takenBy($dee)->create();
    $ironMan = SetSong::factory()->for($sabbath)->for(Song::factory()->create(['title' => 'Iron Man']))->create(['position' => 2]);
    Slot::factory()->for($ironMan)->forPart('vocals')->free()->create();
    SetSong::factory()->for(Set::factory()->for($jam)->state(['name' => 'Motown', 'position' => 2, 'owner_person_id' => $dee->id]))->create();
    $jam->forceFill(['on_stage_set_id' => $sabbath->id, 'on_stage_at' => now()->subMinute()])->save();

    visit("/display/{$display->code}")
        ->resize(1280, 720)
        ->assertSee('On now')
        ->assertSee('Paranoid')
        ->assertSee('1 of 2 in Black Sabbath')
        ->assertSee('Dee Kaur')
        ->assertSeeIn('[aria-label^="Sets "]', 'Motown')
        ->assertDontSee('Running order')
        ->assertSeeIn('[aria-label="Can you jump on?"]', 'Vocals')
        ->assertSeeIn('[aria-label="Can you jump on?"]', 'Iron Man')
        ->assertSee('Scan to sign up,')
        ->assertNoJavaScriptErrors();
});

it('moves on to the next song on its own when the host ticks one, with the clock showing', function (): void {
    $display = Display::factory()->create();
    $jam = Jam::factory()->create(['display_id' => $display->id, 'starts_on' => today(), 'status' => JamStatus::InSession]);
    $sabbath = Set::factory()->for($jam)->create(['name' => 'Black Sabbath']);
    $paranoid = SetSong::factory()->for($sabbath)->for(Song::factory()->create(['title' => 'Paranoid']))->create(['position' => 1]);
    SetSong::factory()->for($sabbath)->for(Song::factory()->create(['title' => 'Iron Man']))->create(['position' => 2]);
    $jam->forceFill(['on_stage_set_id' => $sabbath->id, 'on_stage_at' => now()->subMinute()])->save();

    $page = visit("/display/{$display->code}")
        ->resize(1280, 720)
        ->assertSee('Paranoid')
        ->assertPresent('[aria-label="Time now"]');

    $paranoid->forceFill(['played_at' => now()])->save();

    $page->wait(12)
        ->assertSee('Iron Man')
        ->assertDontSee('Paranoid')
        ->assertNoJavaScriptErrors();
});

it('counts down to last orders at the bar from 15 minutes before, then says the bar is closed', function (): void {
    $zone = (string) config('app.jam_timezone');
    $venue = Venue::factory()->create(['last_orders_at' => now($zone)->addMinutes(10)->format('H:i')]);
    $display = Display::factory()->create();
    Jam::factory()->create(['display_id' => $display->id, 'starts_on' => now($zone)->toDateString(), 'start_time' => '00:00', 'venue_id' => $venue->id]);

    visit("/display/{$display->code}")
        ->resize(1280, 720)
        ->assertSee('Last orders at the bar')
        ->assertSeeIn('[role="status"]', 'minutes')
        ->assertNoJavaScriptErrors();

    $venue->update(['last_orders_at' => now($zone)->subMinute()->format('H:i')]);

    visit("/display/{$display->code}")
        ->resize(1280, 720)
        ->assertSee('Bar closed')
        ->assertDontSee('Last orders at the bar');
})->skip(fn (): bool => now((string) config('app.jam_timezone'))->format('H') === '23', 'last orders would fall after midnight');

it('says Between sets, not who is next, until the host starts a set (user decision 2027-01-01)', function (): void {
    $display = Display::factory()->create();
    $jam = Jam::factory()->inSession()->create(['name' => 'Friday jam', 'display_id' => $display->id]);
    $dee = Person::factory()->create(['name' => 'Dee Kaur']);
    SetSong::factory()->for(Set::factory()->for($jam)->played()->state(['name' => 'Black Sabbath', 'position' => 1, 'owner_person_id' => $dee->id]))->played()->create();
    SetSong::factory()->for(Set::factory()->for($jam)->state(['name' => 'Motown', 'position' => 2, 'owner_person_id' => $dee->id]))->create();

    visit("/display/{$display->code}")
        ->resize(1280, 720)
        ->assertSee('Between sets')
        ->assertSee('Next set soon')
        ->assertSee('Black Sabbath done')
        ->assertDontSee('Next on stage')
        ->assertSeeIn('[aria-label^="Sets "]', 'Motown')
        ->screenshot(filename: 'display-between-sets')
        ->assertNoJavaScriptErrors();
});

it('shows a free jam by its name, description and who is playing, never its notes (user decision 2027-01-02)', function (): void {
    $display = Display::factory()->create();
    $jam = Jam::factory()->inSession()->create(['name' => 'Friday jam', 'display_id' => $display->id]);
    $birthday = Set::factory()->for($jam)->freeJam()->create(['name' => 'Birthday band', 'description' => 'Happy 40th, Jo!', 'free_jam_notes' => 'Cake comes out after', 'position' => 1]);
    FreeJamPlayer::factory()->for($birthday)->create(['person_id' => Person::factory()->create(['name' => 'Jo Bloggs'])->id]);
    FreeJamPlayer::factory()->for($birthday)->writtenIn('Dave')->create(['position' => 2]);
    $jam->forceFill(['on_stage_set_id' => $birthday->id, 'on_stage_at' => now()])->save();

    visit("/display/{$display->code}")
        ->resize(1280, 720)
        ->assertSee('Birthday band')
        ->assertSee('Happy 40th, Jo!')
        ->assertSee('Jo Bloggs · Dave')
        ->assertDontSee('Cake comes out after')
        ->screenshot(filename: 'display-free-jam')
        ->assertNoJavaScriptErrors();
});
