<?php

use App\Models\User;

it('starts with tips unasked and none seen', function (): void {
    $this->actingAs(User::factory()->create())
        ->getJson('/api/v1/me')
        ->assertOk()
        ->assertJsonPath('data.tips', null)
        ->assertJsonPath('data.tips_seen', []);
});

it('turns tips on and off', function (): void {
    $user = User::factory()->create();

    $this->actingAs($user)->putJson('/api/v1/me/tips', ['on' => true])->assertOk()->assertJsonPath('data.tips', true);
    $this->actingAs($user)->putJson('/api/v1/me/tips', ['on' => false])->assertOk()->assertJsonPath('data.tips', false);

    expect($user->fresh()->tips)->toBeFalse();
});

it('remembers each page whose tips were seen, once', function (): void {
    $user = User::factory()->create();

    $this->actingAs($user)->postJson('/api/v1/me/tips/seen', ['page' => 'home'])->assertOk();
    $this->actingAs($user)->postJson('/api/v1/me/tips/seen', ['page' => 'jam'])->assertOk();
    $this->actingAs($user)->postJson('/api/v1/me/tips/seen', ['page' => 'home'])
        ->assertOk()
        ->assertJsonPath('data.tips_seen', ['home', 'jam']);
});

it('refuses a page without tips', function (): void {
    $this->actingAs(User::factory()->create())
        ->postJson('/api/v1/me/tips/seen', ['page' => 'display'])
        ->assertUnprocessable()
        ->assertJsonValidationErrors('page');
});

it('shows every page’s tips again, turning tips on', function (): void {
    $user = User::factory()->create();
    $user->forceFill(['tips' => false, 'tips_seen' => ['home', 'set']])->save();

    $this->actingAs($user)->deleteJson('/api/v1/me/tips/seen')
        ->assertOk()
        ->assertJsonPath('data.tips', true)
        ->assertJsonPath('data.tips_seen', []);
});
