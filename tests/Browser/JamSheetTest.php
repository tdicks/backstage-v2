<?php

use App\Models\Jam;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\Song;
use App\Models\User;

it('opens a jam from the list, signs up, says who is coming, and takes the name off again', function (): void {
    $user = User::factory()->create();
    $jam = Jam::factory()->create(['name' => 'Friday jam']);
    $set = Set::factory()->for($jam)->create(['name' => 'Early doors']);
    $valerie = SetSong::factory()->for($set)->for(Song::factory()->create(['title' => 'Valerie', 'artist' => 'Amy Winehouse']))->create();
    Slot::factory()->for($valerie)->forPart('vocals')->takenBy(Person::factory()->account()->create(['name' => 'Priya']))->create(['position' => 1]);
    $bass = Slot::factory()->for($valerie)->forPart('bass')->free()->create(['position' => 2]);
    $this->actingAs($user);

    visit('/jams')
        ->assertSee('Coming up')
        ->click('Friday jam')
        ->assertSee('Early doors')
        ->click('[aria-label="Sign up for bass on Valerie"]')
        ->assertPresent('[aria-label="Take your name off bass on Valerie"]')
        ->click('Coming')
        ->assertAttribute('[aria-pressed="true"]', 'aria-pressed', 'true')
        ->screenshot(filename: 'jam-sheet')
        ->click('[aria-label="Take your name off bass on Valerie"]')
        ->assertSee('Took your name off bass on Valerie')
        ->assertPresent('[aria-label="Sign up for bass on Valerie"]')
        ->assertNoJavaScriptErrors();

    expect($bass->fresh()->person_id)->toBeNull()
        ->and($jam->attendances()->sole()->person_id)->toBe($user->person->id);
});
