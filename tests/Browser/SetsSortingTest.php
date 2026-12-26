<?php

use App\Models\Jam;
use App\Models\Set;
use App\Models\User;

it('sorts sets inside their sections, and says under Yours what others have (agreed 2026-12-26)', function (): void {
    $me = User::factory()->create();
    $jam = Jam::factory()->create(['name' => 'Jazz night', 'starts_on' => today()->addWeeks(2)]);
    $earlier = Jam::factory()->create(['name' => 'Friday jam', 'starts_on' => today()->addWeek()]);
    Set::factory()->for($jam)->create(['owner_person_id' => $me->person->id, 'name' => 'Zebra set', 'created_at' => now()->subDays(9)]);
    Set::factory()->for($earlier)->create(['owner_person_id' => $me->person->id, 'name' => 'Apple set', 'created_at' => now()->subDay()]);
    Set::factory()->for($jam)->create(['name' => 'Someone else’s']);
    $this->actingAs($me);

    visit('/sets')
        ->on()->mobile()
        ->assertSee('Showing your sets. 1 more by others.')
        ->click('[aria-label="Order: By jam"]')
        ->click('button:text-is("A–Z")')
        ->assertQueryStringHas('order', 'az')
        ->assertSeeIn('[aria-label="Scheduled sets"] li:first-child', 'Apple set')
        ->click('[aria-label="Order: A–Z"]')
        ->click('button:text-is("Newest")')
        ->assertSeeIn('[aria-label="Scheduled sets"] li:first-child', 'Apple set')
        ->click('button:text-is("See everyone\'s")')
        ->assertSee('Someone else’s')
        ->assertNoJavaScriptErrors();
});
