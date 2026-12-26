<?php

use App\Models\Display;
use App\Models\Jam;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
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
