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
        ->assertPresent('input[placeholder="Find a song or who it\'s by"]')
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

it('asks for a log-in link from the login page, carrying the email over', function (): void {
    User::factory()->create(['email' => 'sam@example.com']);

    visit('/login')
        ->on()->mobile()
        ->assertSee('Log in')
        ->type('[autocomplete="email"]', 'sam@example.com')
        ->click('a[href^="/forgot-password"]')
        ->assertSee('Email me a link to log in')
        ->assertValue('[autocomplete="email"]', 'sam@example.com')
        ->press('Send the link')
        ->assertSee('Check your email')
        ->assertSee('It works once, for an hour.')
        ->screenshot(filename: 'forgotten-password')
        ->assertNoJavaScriptErrors();
});
