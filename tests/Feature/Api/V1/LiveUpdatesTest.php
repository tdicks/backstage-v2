<?php

use App\Events\PlannedSetChanged;
use App\Events\SheetChanged;
use App\Models\Jam;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\User;
use Illuminate\Support\Facades\Broadcast;
use Illuminate\Support\Facades\Event;

function liveSlot(?Set $set = null): Slot
{
    return Slot::factory()->for(SetSong::factory()->for($set ?? Set::factory()))->forPart('bass')->free()->create();
}

it("tells everyone with the jam's sheet open when someone changes it, and who did", function (): void {
    Event::fake([SheetChanged::class]);
    $user = User::factory()->create();
    $user->person->update(['name' => 'Sam']);
    $slot = liveSlot();
    $jamId = $slot->setSong->set->jam_id;

    $this->actingAs($user)->postJson(route('api.v1.slots.sign-up', $slot), ['version' => $slot->version])->assertOk();

    Event::assertDispatchedTimes(SheetChanged::class, 1);
    Event::assertDispatched(SheetChanged::class, fn (SheetChanged $event): bool => $event->jamId === $jamId
        && $event->broadcastOn()->name === "presence-jam.{$jamId}"
        && $event->broadcastAs() === 'sheet.changed'
        && $event->broadcastWith() === ['jam_id' => $jamId, 'by' => ['id' => $user->id, 'name' => 'Sam']]);
});

it('says nothing for reads, or for changes that failed', function (): void {
    Event::fake([SheetChanged::class]);
    $user = User::factory()->create();
    $slot = liveSlot();

    $this->actingAs($user)->getJson(route('api.v1.jams.show', $slot->setSong->set->jam_id))->assertOk();
    $this->actingAs($user)->postJson(route('api.v1.slots.sign-up', $slot), ['version' => $slot->version + 5])->assertConflict();

    Event::assertNotDispatched(SheetChanged::class);
});

it('tells the jam a set left when it is deleted or unscheduled, and the jam it joins', function (): void {
    Event::fake([SheetChanged::class]);
    $owner = User::factory()->create();
    $jam = Jam::factory()->create(['starts_on' => now()->addWeek()->toDateString()]);
    $set = Set::factory()->for($jam)->create(['owner_person_id' => $owner->person->id]);

    $this->actingAs($owner)->deleteJson(route('api.v1.sets.jam.destroy', $set))->assertOk();
    Event::assertDispatched(SheetChanged::class, fn (SheetChanged $event): bool => $event->jamId === $jam->id);

    $other = Jam::factory()->create(['starts_on' => now()->addWeeks(2)->toDateString()]);
    $this->actingAs($owner)->putJson(route('api.v1.sets.jam.update', $set), ['jam_id' => $other->id])->assertOk();
    Event::assertDispatched(SheetChanged::class, fn (SheetChanged $event): bool => $event->jamId === $other->id);
});

it("lets anyone who can see the sheet join the jam's channel, and shows them by name", function (): void {
    config([
        'broadcasting.default' => 'reverb',
        'broadcasting.connections.reverb.key' => 'test-key',
        'broadcasting.connections.reverb.secret' => 'test-secret',
        'broadcasting.connections.reverb.app_id' => 'test-app',
    ]);
    // Channels are registered on the broadcaster in use at boot, which in tests is the null one.
    Broadcast::forgetDrivers();
    require base_path('routes/channels.php');
    $user = User::factory()->create();
    $user->person->update(['name' => 'Jo']);
    $jam = Jam::factory()->create();

    $response = $this->actingAs($user)->postJson('/api/broadcasting/auth', ['socket_id' => '1234.5678', 'channel_name' => "presence-jam.{$jam->id}"])
        ->assertOk();

    expect(json_decode($response->json('channel_data'), true))->toBe(['user_id' => (string) $user->id, 'user_info' => ['id' => $user->id, 'name' => 'Jo']]);
});

it("tells everyone with a planned set's page open when someone changes it, on the set's own channel", function (): void {
    Event::fake([SheetChanged::class, PlannedSetChanged::class]);
    $owner = User::factory()->create();
    $owner->person->update(['name' => 'Sam']);
    $set = Set::factory()->create(['jam_id' => null, 'owner_person_id' => $owner->person->id]);
    $slot = liveSlot($set);

    $this->actingAs($owner)->postJson(route('api.v1.slots.sign-up', $slot), ['version' => $slot->version])->assertOk();

    Event::assertNotDispatched(SheetChanged::class);
    Event::assertDispatchedTimes(PlannedSetChanged::class, 1);
    Event::assertDispatched(PlannedSetChanged::class, fn (PlannedSetChanged $event): bool => $event->setId === $set->id
        && $event->broadcastOn()->name === "presence-set.{$set->id}"
        && $event->broadcastAs() === 'sheet.changed'
        && $event->broadcastWith() === ['set_id' => $set->id, 'by' => ['id' => $owner->id, 'name' => 'Sam']]);
});

it("tells a planned set's page when it's scheduled or unscheduled, and the jam too", function (): void {
    Event::fake([SheetChanged::class, PlannedSetChanged::class]);
    $owner = User::factory()->create();
    $jam = Jam::factory()->create(['starts_on' => now()->addWeek()->toDateString()]);
    $set = Set::factory()->create(['jam_id' => null, 'owner_person_id' => $owner->person->id]);

    $this->actingAs($owner)->putJson(route('api.v1.sets.jam.update', $set), ['jam_id' => $jam->id])->assertOk();
    Event::assertDispatched(PlannedSetChanged::class, fn (PlannedSetChanged $event): bool => $event->setId === $set->id);
    Event::assertDispatched(SheetChanged::class, fn (SheetChanged $event): bool => $event->jamId === $jam->id);

    Event::fake([SheetChanged::class, PlannedSetChanged::class]);
    $this->actingAs($owner)->deleteJson(route('api.v1.sets.jam.destroy', $set->fresh()))->assertOk();
    Event::assertDispatched(PlannedSetChanged::class, fn (PlannedSetChanged $event): bool => $event->setId === $set->id);
    Event::assertDispatched(SheetChanged::class, fn (SheetChanged $event): bool => $event->jamId === $jam->id);
});

it('lets only the people who can see a planned set join its channel', function (): void {
    config([
        'broadcasting.default' => 'reverb',
        'broadcasting.connections.reverb.key' => 'test-key',
        'broadcasting.connections.reverb.secret' => 'test-secret',
        'broadcasting.connections.reverb.app_id' => 'test-app',
    ]);
    Broadcast::forgetDrivers();
    require base_path('routes/channels.php');
    $owner = User::factory()->create();
    $owner->person->update(['name' => 'Jo']);
    $set = Set::factory()->create(['jam_id' => null, 'owner_person_id' => $owner->person->id]);
    $join = fn (User $user) => $this->actingAs($user)->postJson('/api/broadcasting/auth', ['socket_id' => '1234.5678', 'channel_name' => "presence-set.{$set->id}"]);

    $response = $join($owner)->assertOk();
    expect(json_decode($response->json('channel_data'), true))->toBe(['user_id' => (string) $owner->id, 'user_info' => ['id' => $owner->id, 'name' => 'Jo']]);

    $join(User::factory()->create())->assertForbidden();
});

it("keeps people who aren't signed in out of the jam's channel", function (): void {
    $jam = Jam::factory()->create();

    $this->postJson('/api/broadcasting/auth', ['socket_id' => '1234.5678', 'channel_name' => "presence-jam.{$jam->id}"])->assertUnauthorized();
});

it('gives the app where to connect only when live updates are set up', function (): void {
    $this->get('/')->assertDontSee('name="app-live"', false);

    config([
        'broadcasting.default' => 'reverb',
        'broadcasting.connections.reverb.key' => 'public-key',
        'broadcasting.connections.reverb.secret' => 'never-shown',
        'broadcasting.connections.reverb.browser' => ['host' => 'ws.example.test', 'port' => 443, 'scheme' => 'https'],
    ]);

    $this->get('/')
        ->assertSee('name="app-live"', false)
        ->assertSee('public-key')
        ->assertSee('ws.example.test')
        ->assertDontSee('never-shown');
});
