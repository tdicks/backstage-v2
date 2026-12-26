<?php

use App\Models\Display;
use App\Models\Jam;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\Venue;

it('shows the logo on a day with no jam, to a screen that never signs in', function (): void {
    $display = Display::factory()->create();
    Jam::factory()->create(['display_id' => $display->id, 'starts_on' => today()->addWeek()]);

    $this->getJson(route('api.v1.screens.show', $display->code))
        ->assertOk()
        ->assertJsonPath('data.jam', null)
        ->assertJsonPath('data.logo_url', null);
});

it('says a reset or unknown address has moved', function (): void {
    $this->getJson(route('api.v1.screens.show', str_repeat('x', 32)))->assertNotFound();
});

it('shows the jam on its day: the sets still to come, who is on them and the parts still open', function (): void {
    $display = Display::factory()->create();
    $jam = Jam::factory()->create([
        'display_id' => $display->id,
        'name' => 'Friday jam',
        'starts_on' => today(),
        'start_time' => '19:30',
        'venue_id' => Venue::factory()->create(['name' => 'The Crown'])->id,
    ]);
    $sam = Person::factory()->create(['name' => 'Sam Reid']);
    $dee = Person::factory()->create(['name' => 'Dee Kaur']);
    $first = Set::factory()->for($jam)->create(['name' => 'Heavy hour', 'position' => 1, 'owner_person_id' => $sam->id]);
    $song = SetSong::factory()->for($first)->create();
    Slot::factory()->for($song)->forPart('drums')->takenBy($dee)->create();
    Slot::factory()->for($song)->forPart('vocals')->free()->create();
    $second = Set::factory()->for($jam)->notTakingNames()->create(['name' => 'Closed one', 'position' => 2, 'owner_person_id' => $dee->id]);
    Slot::factory()->for(SetSong::factory()->for($second))->forPart('bass')->free()->create();
    Set::factory()->for($jam)->played()->create(['name' => 'Done already', 'position' => 0]);

    $this->getJson(route('api.v1.screens.show', $display->code))
        ->assertOk()
        ->assertJsonPath('data.jam.name', 'Friday jam')
        ->assertJsonPath('data.jam.venue', 'The Crown')
        ->assertJsonPath('data.jam.start_time', '19:30')
        ->assertJsonPath('data.jam.open_parts', 1)
        ->assertJsonPath('data.jam.sets.0.name', 'Heavy hour')
        ->assertJsonPath('data.jam.sets.0.place', 1)
        ->assertJsonPath('data.jam.sets.0.people', ['Sam Reid', 'Dee Kaur'])
        ->assertJsonPath('data.jam.sets.0.open', 'vocals open')
        ->assertJsonPath('data.jam.sets.1.open', null)
        ->assertJsonCount(2, 'data.jam.sets')
        ->assertJson(fn ($json) => $json->where('data.jam.sign_up_qr', fn (string $qr): bool => str_starts_with($qr, 'data:image/svg+xml;base64,'))->etc());
});
