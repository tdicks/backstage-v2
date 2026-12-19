<?php

use App\Models\User;

it('lets someone join from the login page, say what they play, and land on Home', function (): void {
    visit('/login')
        ->on()->mobile()
        ->click('Join Backstage')
        ->assertSee('For signing up to play at jams.')
        ->type('[autocomplete="name"]', 'Sam Taylor')
        ->type('[autocomplete="email"]', 'sam@example.com')
        ->type('[autocomplete="new-password"]', 'long enough')
        ->screenshot(filename: 'join')
        ->press('Join')
        ->assertSee("You're in, Sam")
        ->click('Bass')
        ->screenshot(filename: 'what-you-play')
        ->press('Done')
        ->assertSee('Welcome to Backstage, Sam')
        ->assertPathIs('/')
        ->screenshot(filename: 'welcome')
        ->assertNoJavaScriptErrors();

    $user = User::query()->where('email', 'sam@example.com')->sole();
    expect($user->person->parts->pluck('key')->all())->toBe(['bass']);
});
