<?php

use App\Models\Jam;
use App\Models\User;
use App\Models\Venue;

it('lists saved venues, most recently used first', function (): void {
    $crown = Venue::factory()->create(['name' => 'The Crown']);
    $hopPole = Venue::factory()->create(['name' => 'The Hop Pole']);
    Venue::factory()->create(['name' => 'Arches']);
    Jam::factory()->atVenue($crown)->create(['starts_on' => now()->subMonth()]);
    Jam::factory()->atVenue($hopPole)->create(['starts_on' => now()->addWeek()]);

    $this->actingAs(User::factory()->admin()->create())->getJson(route('api.v1.venues.index'))
        ->assertOk()
        ->assertJsonPath('data.*.name', ['The Hop Pole', 'The Crown', 'Arches']);
});

it('saves a new venue with its address', function (): void {
    $this->actingAs(User::factory()->admin()->create())
        ->postJson(route('api.v1.venues.store'), ['name' => '  The   Lamb ', 'address' => "94 Lamb's Conduit St, London WC1N 3LZ"])
        ->assertCreated()
        ->assertJsonPath('data.name', 'The Lamb')
        ->assertJsonPath('data.map_url', 'https://www.google.com/maps/search/?api=1&query=The%20Lamb%2C%2094%20Lamb%27s%20Conduit%20St%2C%20London%20WC1N%203LZ');
});

it('reuses a saved venue written with different case, filling in a missing address', function (): void {
    $venue = Venue::factory()->withoutAddress()->create(['name' => 'The Crown']);

    $this->actingAs(User::factory()->admin()->create())
        ->postJson(route('api.v1.venues.store'), ['name' => 'the crown', 'address' => '12 High St'])
        ->assertOk()
        ->assertJsonPath('data.id', $venue->id)
        ->assertJsonPath('data.name', 'The Crown')
        ->assertJsonPath('data.address', '12 High St');

    expect(Venue::query()->count())->toBe(1);
});

it('fixes an address everywhere the venue is used', function (): void {
    $venue = Venue::factory()->create(['name' => 'The Crown']);
    $jam = Jam::factory()->atVenue($venue)->create();
    $admin = User::factory()->admin()->create();

    $this->actingAs($admin)->patchJson(route('api.v1.venues.update', $venue), ['address' => '14 High St'])
        ->assertOk()
        ->assertJsonPath('data.address', '14 High St');

    $this->actingAs($admin)->getJson(route('api.v1.jams.show', $jam))
        ->assertJsonPath('data.venue.address', '14 High St');
});

it('maps by name alone when there is no address', function (): void {
    expect(Venue::factory()->withoutAddress()->make(['name' => 'The Crown'])->mapUrl())
        ->toBe('https://www.google.com/maps/search/?api=1&query=The%20Crown');
});

it('keeps venues to admins', function (): void {
    $member = User::factory()->create();
    $venue = Venue::factory()->create();

    $this->actingAs($member)->getJson(route('api.v1.venues.index'))->assertForbidden();
    $this->actingAs($member)->postJson(route('api.v1.venues.store'), ['name' => 'Mine'])
        ->assertForbidden()
        ->assertJsonPath('message', 'Only admins look after venues.');
    $this->actingAs($member)->patchJson(route('api.v1.venues.update', $venue), ['address' => 'x'])->assertForbidden();
});
