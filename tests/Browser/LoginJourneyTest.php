<?php

use App\Models\User;

it('sends a visitor to log in, then into the five places', function (): void {
    $user = User::factory()->create([
        'name' => 'Alex Rivera',
        'email' => 'alex@example.com',
        'password' => 'secret-password',
    ]);

    visit('/songbook')
        ->assertPathIs('/login')
        ->fill('Email', $user->email)
        ->fill('Password', 'secret-password')
        ->click('Log in')
        ->assertPathIs('/songbook')
        ->assertSee('Every song in the shared songbook')
        ->click('You')
        ->assertSee('Alex Rivera')
        ->click('Log out')
        ->assertPathIs('/login')
        ->assertNoJavaScriptErrors();
});

it('tells someone when their password is wrong', function (): void {
    $user = User::factory()->create(['password' => 'secret-password']);

    visit('/login')
        ->fill('Email', $user->email)
        ->fill('Password', 'not-it')
        ->click('Log in')
        ->assertSee("That email and password don't match.")
        ->assertPathIs('/login');
});
