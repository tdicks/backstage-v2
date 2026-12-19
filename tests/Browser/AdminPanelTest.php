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
