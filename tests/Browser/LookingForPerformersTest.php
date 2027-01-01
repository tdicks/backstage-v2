<?php

use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\Song;
use App\Models\User;

it('pins a planned set up for everyone, who find it on Sets and put their name down (agreed 2026-12-26)', function (): void {
    $sofie = User::factory()->create();
    $set = Set::factory()->planned()->create(['owner_person_id' => $sofie->person->id, 'name' => 'Alter Bridge']);
    $drums = Slot::factory()->for(SetSong::factory()->for($set)->for(Song::factory()->create(['title' => 'Blackbird']))->create())->forPart('drums')->free()->create();
    $this->actingAs($sofie);

    visit("/sets/{$set->id}")
        ->on()->mobile()
        ->click('[aria-label="Set options"]')
        ->click('button:has-text("Who can see this set?")')
        ->click('button:text-is("Look for performers")')
        ->assertSee('Alter Bridge is looking for performers')
        ->assertSee('Everyone can see this set and sign up')
        ->screenshot(filename: 'looking-for-performers')
        ->assertNoJavaScriptErrors();

    expect($set->fresh()->is_looking_for_performers)->toBeTrue();

    $jo = User::factory()->create();
    $this->actingAs($jo);

    visit('/sets?filter=everyone')
        ->on()->mobile()
        ->assertSee('Looking for performers')
        ->click('Alter Bridge')
        ->assertSee('Blackbird')
        ->click('button:has-text("Free")')
        ->click('button:text-is("Take it")')
        ->assertNoJavaScriptErrors();

    expect($drums->fresh()->person_id)->toBe($jo->person->id);
});
