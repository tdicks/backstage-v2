<?php

use App\Models\Jam;
use App\Models\Notice;
use App\Models\Set;
use App\Models\User;

it("lets an admin tap Edit on someone else's set, change it, and tells the owner", function (): void {
    $owner = User::factory()->create();
    $owner->person->update(['name' => 'Sofie Walker']);
    $admin = User::factory()->admin()->create();
    $admin->person->update(['name' => 'Sam']);
    $jam = Jam::factory()->create(['name' => 'Friday jam']);
    $set = Set::factory()->for($jam)->create(['owner_person_id' => $owner->person->id, 'name' => 'Cygnus? I Hardly Know Us']);
    $this->actingAs($admin);

    visit("/jams/{$jam->id}")
        ->on()->mobile()
        ->assertSee('Cygnus? I Hardly Know Us')
        ->assertMissing('[aria-label="Set name"]')
        ->click('[aria-label="Open Cygnus? I Hardly Know Us"]')
        ->assertSee('Friday jam')
        ->assertMissing('[aria-label="Set name"]')
        ->click('[aria-label="Edit Cygnus? I Hardly Know Us"]')
        ->assertSee('Editing as admin')
        ->screenshot(filename: 'editing-others-sets')
        ->type('[aria-label="Set name"]', 'Cygnus')
        ->keys('[aria-label="Set name"]', 'Enter')
        ->click('button:text-is("Done")')
        ->assertSee('Cygnus')
        ->assertMissing('[aria-label="Set name"]')
        ->assertNoJavaScriptErrors();

    expect($set->fresh()->name)->toBe('Cygnus')
        ->and(Notice::query()->where('person_id', $owner->person->id)->sole()->text())
        ->toBe('Sam (admin) changed Cygnus: renamed this set from Cygnus? I Hardly Know Us');
});
