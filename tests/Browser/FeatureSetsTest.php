<?php

use App\Models\Jam;
use App\Models\Set;
use App\Models\User;

it("lets the jam's host feature a set, which shows first with a gold edge but keeps its running order", function (): void {
    $host = User::factory()->create();
    $host->person->update(['name' => 'Hana']);
    $jam = Jam::factory()->create(['name' => 'Friday jam', 'host_person_id' => $host->person->id]);
    Set::factory()->for($jam)->create(['name' => 'Funk hour', 'position' => 1]);
    $soul = Set::factory()->for($jam)->create(['name' => 'Soul corner', 'position' => 2]);
    $this->actingAs($host);

    visit("/jams/{$jam->id}")
        ->on()->mobile()
        ->click('[aria-label="Edit Soul corner"]')
        ->click('article[aria-label="Soul corner"] button:has-text("Options")')
        ->click('button:text-is("★ Feature this set")')
        ->assertSee('Featured Soul corner')
        ->click('button:text-is("Done")')
        ->screenshot(filename: 'feature-sets')
        ->assertNoJavaScriptErrors();

    expect($soul->fresh())->is_featured->toBeTrue()->position->toBe(2);
});
