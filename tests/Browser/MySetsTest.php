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
        ->assertSee('Tonight · Friday jam')
        ->assertSee('drums free')
        ->assertSee("You're on 1 song")
        ->screenshot(filename: 'my-sets')
        ->click('a[aria-label="Funk hour, Friday jam"]')
        ->assertPathIs("/jams/{$jam->id}")
        ->assertSee('Superstition')
        ->assertNoJavaScriptErrors();
});
