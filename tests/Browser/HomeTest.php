<?php

use App\Models\Jam;
use App\Models\Notice;
use App\Models\Part;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\Song;
use App\Models\SwapAsk;
use App\Models\User;

it('answers an ask from Home, sees what changed, and the Home tab counts what needs you', function (): void {
    $jo = User::factory()->create();
    $jo->person->update(['name' => 'Jo']);
    $jo->person->parts()->sync(Part::query()->where('key', 'keys')->pluck('id'));
    $sam = User::factory()->create();
    $sam->person->update(['name' => 'Sam']);
    $jam = Jam::factory()->create(['name' => 'Friday jam', 'starts_on' => now()->addDays(3)->toDateString()]);
    $set = Set::factory()->for($jam)->create(['name' => "Priya's set"]);
    $setSong = SetSong::factory()->for($set)->for(Song::factory()->create(['title' => 'Valerie']))->create();
    $bass = Slot::factory()->for($setSong)->forPart('bass')->takenBy($jo->person)->create(['position' => 1]);
    // Not on Valerie (you're on it already), so it's another song that needs keys.
    Slot::factory()->for(SetSong::factory()->for($set)->for(Song::factory()->create(['title' => 'Rehab']))->create(['position' => 2]))->forPart('keys')->free()->create();
    SwapAsk::factory()->for($bass)->create(['person_id' => $sam->person->id]);
    Notice::factory()->for($jo->person)->create(['data' => ['actor' => 'Dan', 'part' => 'Drums', 'song' => 'Hey Ya!', 'jam_id' => $jam->id]]);
    $this->actingAs($jo);

    visit('/')
        ->on()->mobile()
        ->assertSee('Sam asked for your bass on Valerie')
        ->assertSee('Dan removed you from drums on Hey Ya!')
        ->assertSee('Parts you could play')
        ->assertPresent('button[aria-label="Sign up for keys on Rehab"]')
        ->assertPresent('nav a[data-needs-you="1"]')
        ->screenshot(filename: 'home-needs-you')
        ->click('Let Sam have bass')
        ->assertSee("Sam's on bass now")
        ->assertSee('You let Sam have bass on Valerie')
        ->assertNoJavaScriptErrors();

    expect($bass->fresh()->person_id)->toBe($sam->person->id)
        ->and(Notice::query()->where('person_id', $sam->person->id)->sole()->text())->toBe('Jo let you have bass on Valerie');
});
