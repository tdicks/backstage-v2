<?php

use App\Filament\Pages\Connection;
use App\Models\Jam;
use App\Models\User;
use App\Support\Sheet\LiveHealth;
use Livewire\Livewire;

it('says live updates are off when broadcasting isn\'t Reverb', function (): void {
    config(['broadcasting.default' => 'log']);
    $this->actingAs(User::factory()->admin()->create());

    Livewire::test(Connection::class)
        ->assertOk()
        ->assertSee('Live updates are off')
        ->assertSee('Broadcasting: log')
        ->assertSee('Phones connect to: nowhere');
});

it('says when the Reverb server can\'t be reached', function (): void {
    config([
        'broadcasting.default' => 'reverb',
        'broadcasting.connections.reverb.key' => 'key',
        'broadcasting.connections.reverb.secret' => 'secret',
        'broadcasting.connections.reverb.app_id' => '1',
        'broadcasting.connections.reverb.options' => ['host' => '127.0.0.1', 'port' => 1, 'scheme' => 'http', 'useTLS' => false],
        'broadcasting.connections.reverb.browser' => ['host' => 'ws.example.test', 'port' => 443, 'scheme' => 'https'],
    ]);
    $this->actingAs(User::factory()->admin()->create());

    Livewire::test(Connection::class)
        ->assertOk()
        ->assertSee('Can’t reach the Reverb server')
        ->assertSee('Phones connect to: https://ws.example.test:443')
        ->assertDontSee('Connected now');
});

it('names who has each jam open', function (): void {
    $jam = Jam::factory()->create(['name' => 'Friday jam']);
    $sam = User::factory()->create();
    $sam->person->update(['name' => 'Sam']);
    $jo = User::factory()->create();
    $jo->person->update(['name' => 'Jo']);

    expect(LiveHealth::peopleOnJams(["presence-jam.{$jam->id}" => [$sam->id, $jo->id], 'presence-other' => [1]]))
        ->toBe([['jam' => 'Friday jam', 'people' => ['Jo', 'Sam']]]);
});

it('is for admins only', function (): void {
    $this->actingAs(User::factory()->create());

    $this->get(Connection::getUrl())->assertForbidden();
});
