<?php

use App\Enums\JamStatus;
use App\Models\Display;
use App\Models\Jam;
use App\Models\User;
use App\Models\Venue;

it('gives a new jam its venue\'s display, otherwise the one for any jam without its own', function (): void {
    $admin = User::factory()->admin()->create();
    $laptop = Display::factory()->forAnyJam()->create();
    $bar = Display::factory()->create(['name' => 'Bar TV']);
    $anchor = Venue::factory()->create();
    $anchor->forceFill(['display_id' => $bar->id])->save();
    $crown = Venue::factory()->create();

    $this->actingAs($admin)->postJson(route('api.v1.jams.store'), ['starts_on' => '2027-01-15', 'venue_id' => $anchor->id])
        ->assertCreated()
        ->assertJsonPath('data.display.name', 'Bar TV');
    $this->postJson(route('api.v1.jams.store'), ['starts_on' => '2027-01-22', 'venue_id' => $crown->id])
        ->assertJsonPath('data.display.id', $laptop->id);

    $laptop->forceFill(['is_default' => false])->save();
    $this->postJson(route('api.v1.jams.store'), ['starts_on' => '2027-01-29'])
        ->assertJsonPath('data.display', null);
});

it('lets an admin point a jam at another display, or none, and only admins see which', function (): void {
    $bar = Display::factory()->create(['name' => 'Bar TV']);
    $jam = Jam::factory()->create();

    $this->actingAs(User::factory()->admin()->create())
        ->patchJson(route('api.v1.jams.update', $jam), ['version' => 1, 'display_id' => $bar->id])
        ->assertOk()
        ->assertJsonPath('data.display.name', 'Bar TV');

    $this->getJson(route('api.v1.displays.index'))->assertOk()->assertJsonPath('data.0.name', 'Bar TV');

    $this->actingAs(User::factory()->create())
        ->getJson(route('api.v1.jams.show', $jam))
        ->assertJsonPath('data.display', null);
    $this->patchJson(route('api.v1.jams.update', $jam), ['version' => 2, 'display_id' => null])->assertForbidden();

    expect($jam->fresh()->display_id)->toBe($bar->id);
});

it('shows the jam that\'s live on a display, otherwise the one starting next today', function (): void {
    $display = Display::factory()->create();
    $late = Jam::factory()->create(['display_id' => $display->id, 'starts_on' => today(), 'start_time' => '21:00']);
    $early = Jam::factory()->create(['display_id' => $display->id, 'starts_on' => today(), 'start_time' => '18:00']);

    expect($display->jamToday()->id)->toBe($early->id);

    $late->forceFill(['status' => JamStatus::InSession])->save();

    expect($display->jamToday()->id)->toBe($late->id);
});
