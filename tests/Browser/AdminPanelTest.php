<?php

use App\Models\User;

it('lets an admin log in to the back office', function (): void {
    User::factory()->admin()->create(['email' => 'admin@example.com']);

    visit('/admin/login')
        ->assertSee('Sign in')
        ->type('input[type="email"]', 'admin@example.com')
        ->type('input[type="password"]', 'password')
        ->click('button[type="submit"]')
        ->wait(2)
        ->assertSee('Dashboard')
        ->assertPathIs('/admin')
        ->screenshot(filename: 'admin-dashboard')
        ->assertNoJavaScriptErrors();
});

it('shows members on a laptop and still works on a phone', function (): void {
    $this->actingAs(User::factory()->admin()->create(['name' => 'Priya Shah', 'email' => 'priya@example.com']));
    $jo = User::factory()->create(['name' => 'Jo Bloggs', 'email' => 'jo@example.com']);
    User::factory()->invitedBy($jo)->unverified()->create(['name' => 'Sam Taylor', 'email' => 'sam@example.com']);
    User::factory()->unverified()->create(['name' => 'Alex Moore', 'email' => 'alex@example.com', 'created_at' => now()->subDays(3)]);

    visit('/admin/members')
        ->assertSee('Email not confirmed')
        ->assertSee('Sam Taylor')
        ->assertSee('Locked out')
        ->screenshot(filename: 'admin-members')
        ->assertNoJavaScriptErrors();
});

it('fits the members list on a phone', function (): void {
    $this->actingAs(User::factory()->admin()->create(['name' => 'Priya Shah', 'email' => 'priya@example.com']));
    User::factory()->create(['name' => 'Jo Bloggs', 'email' => 'jo@example.com']);

    visit('/admin/members')
        ->on()->mobile()
        ->assertSee('Jo Bloggs')
        ->screenshot(filename: 'admin-members-phone')
        ->assertNoJavaScriptErrors();
});
