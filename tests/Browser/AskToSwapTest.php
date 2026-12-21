<?php

use App\Models\Jam;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\Song;
use App\Models\User;

it('lets a member ask for a part, and the holder let them have the part', function (): void {
    $priya = User::factory()->create();
    $priya->person->update(['name' => 'Priya']);
    $jo = User::factory()->create();
    $jo->person->update(['name' => 'Jo']);
    $sam = User::factory()->create();
    $sam->person->update(['name' => 'Sam']);
    $jam = Jam::factory()->create(['name' => 'Friday jam']);
    $set = Set::factory()->for($jam)->create(['owner_person_id' => $priya->person->id, 'name' => 'Early doors']);
    $song = SetSong::factory()->for($set)->for(Song::factory()->create(['title' => 'Valerie']))->create();
    $bass = Slot::factory()->for($song)->forPart('bass')->takenBy($jo->person)->create();

    $this->actingAs($sam);
    visit("/jams/{$jam->id}")
        ->on()->mobile()
        ->click('[aria-label="Jo on bass, Valerie: ask for bass"]')
        ->click('[aria-label="Ask Jo for bass on Valerie"]')
        ->assertSee('Asked Jo for bass')
        ->screenshot(filename: 'asked-for-bass')
        ->assertNoJavaScriptErrors();

    $this->actingAs($jo);
    visit("/jams/{$jam->id}")
        ->on()->mobile()
        ->assertSee('Sam asked for this')
        ->screenshot(filename: 'jo-asked-for-bass')
        ->click('Let Sam have bass')
        ->assertSee("Sam's on bass now")
        ->assertNoJavaScriptErrors();

    expect($bass->fresh()->person_id)->toBe($sam->person->id);
});
