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
        ->click('button:has-text("1 here, you too")')
        ->assertSee('Going, not here yet · 1')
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
        ->assertSee('Your next jam')
        ->click('button:text-is("I’m here")')
        ->assertSee('You’re checked in at Friday jam')
        ->assertSee('✓ You’re here')
        ->assertNoJavaScriptErrors();
});
