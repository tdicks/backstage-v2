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

    visit("/sets/{$soul->id}")
        ->on()->mobile()
        ->click('button[aria-label^="Edit "]')
        ->click('[aria-label="Set options"]')
        ->click('[role="switch"][aria-label="Featured"]')
        ->assertSee('Featured Soul corner')
        ->assertNoJavaScriptErrors();

    expect($soul->fresh())->is_featured->toBeTrue()->position->toBe(2);

    visit("/jams/{$jam->id}")
        ->on()->mobile()
        ->assertSee('Soul corner')
        ->assertScript('[...document.querySelectorAll("article[aria-label]")].map((article) => article.getAttribute("aria-label")).slice(0, 2).join("|")', 'Soul corner|Funk hour')
        ->screenshot(filename: 'feature-sets')
        ->assertNoJavaScriptErrors();
});
