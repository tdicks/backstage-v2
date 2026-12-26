<?php

use App\Models\Jam;
use App\Models\Notice;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\Song;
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
        ->click('[aria-label="Manage Cygnus? I Hardly Know Us"]')
        ->assertSee('Friday jam')
        ->assertMissing('[name="name"]')
        ->assertMissing('[aria-label="Set options"]')
        ->click('button[aria-label="Edit Sofie Walker’s set as admin"]')
        ->assertSee('Editing Sofie Walker’s set as admin')
        ->click('[aria-label="Set options"]')
        ->click('button:has-text("Name and description")')
        ->screenshot(filename: 'editing-others-sets')
        ->type('[name="name"]', 'Cygnus')
        ->keys('[name="name"]', 'Enter')
        ->assertSee('Saved Cygnus')
        ->click('button[aria-label="Done editing"]')
        ->assertDontSee('Editing Sofie Walker’s set as admin')
        ->assertMissing('[name="name"]')
        ->assertNoJavaScriptErrors();

    expect($set->fresh()->name)->toBe('Cygnus')
        ->and(Notice::query()->where('person_id', $owner->person->id)->sole()->text())
        ->toBe('Sam (admin) changed Cygnus: renamed this set from Cygnus? I Hardly Know Us');
});

it("lets the jam's host choose who plays on someone else's set from its cog on the jam, and tells the owner", function (): void {
    $owner = User::factory()->create();
    $owner->person->update(['name' => 'Priya Shah']);
    $host = User::factory()->create();
    $host->person->update(['name' => 'Lee']);
    $jam = Jam::factory()->create(['name' => 'Friday jam', 'host_person_id' => $host->person->id]);
    $setSong = SetSong::factory()->for(Set::factory()->for($jam)->create(['owner_person_id' => $owner->person->id, 'name' => 'Soul corner']))
        ->create(['song_id' => Song::factory()->create(['title' => 'Superstition'])->id]);
    $jo = Person::factory()->account()->create(['name' => 'Jo Bloggs']);
    $bass = Slot::factory()->for($setSong)->forPart('bass')->create(['person_id' => $jo->id, 'position' => 1]);
    $this->actingAs($host);

    visit("/jams/{$jam->id}")
        ->on()->mobile()
        ->click('button[aria-label="Edit who plays on Soul corner as host"]')
        ->assertSee('Editing as host')
        ->click('button[aria-label="Jo Bloggs on bass, Superstition"]')
        ->click('button:has-text("Take Jo Bloggs off")')
        ->assertSee('Took Jo Bloggs off bass')
        ->assertMissing('[aria-label="Set options"]')
        ->assertNoJavaScriptErrors();

    expect($bass->fresh()->person_id)->toBeNull()
        ->and(Notice::query()->where('person_id', $owner->person->id)->sole()->text())
        ->toContain('Lee (host) changed Soul corner');
});

it("lets an admin tap Edit on a planned set they're on (agreed 2026-12-26)", function (): void {
    $owner = User::factory()->create();
    $owner->person->update(['name' => 'Sofie Walker']);
    $admin = User::factory()->admin()->create();
    $set = Set::factory()->planned()->create(['owner_person_id' => $owner->person->id, 'name' => 'Alter Bridge']);
    $setSong = SetSong::factory()->for($set)->for(Song::factory()->create(['title' => 'Blackbird']))->create();
    Slot::factory()->for($setSong)->forPart('drums')->create(['person_id' => $admin->person->id]);
    $this->actingAs($admin);

    visit("/sets/{$set->id}")
        ->on()->mobile()
        ->assertSee('Alter Bridge')
        ->assertMissing('[aria-label="Set options"]')
        ->click('button[aria-label="Edit Sofie Walker’s set as admin"]')
        ->assertSee('Editing Sofie Walker’s set as admin')
        ->click('[aria-label="Set options"]')
        // An admin editing it can put it on a jam, as its owner can.
        ->assertSee('Schedule it on a jam')
        ->assertNoJavaScriptErrors();
});
