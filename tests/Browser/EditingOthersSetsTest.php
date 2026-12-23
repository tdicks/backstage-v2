<?php

use App\Models\Jam;
use App\Models\Notice;
use App\Models\Set;
use App\Models\User;

it("lets an admin open the cog on someone else's set, change it, and tells the owner", function (): void {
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
        ->click('[aria-label="Manage Cygnus? I Hardly Know Us"]')
        ->assertSee('Friday jam')
        ->assertMissing('[name="name"]')
        ->click('[aria-label="Set options"]')
        ->assertSee('Editing as admin')
        ->click('button:has-text("Name and description")')
        ->screenshot(filename: 'editing-others-sets')
        ->type('[name="name"]', 'Cygnus')
        ->keys('[name="name"]', 'Enter')
        ->assertSee('Renamed Cygnus? I Hardly Know Us to Cygnus')
        ->click('[aria-label="Set options"]')
        ->assertDontSee('Editing as admin')
        ->assertMissing('[name="name"]')
        ->assertNoJavaScriptErrors();

    expect($set->fresh()->name)->toBe('Cygnus')
        ->and(Notice::query()->where('person_id', $owner->person->id)->sole()->text())
        ->toBe('Sam (admin) changed Cygnus: renamed this set from Cygnus? I Hardly Know Us');
});
