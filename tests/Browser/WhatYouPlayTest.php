<?php

use App\Models\User;

it('says what you play from You › About you, tapping parts and writing one in', function (): void {
    $user = User::factory()->create();
    $this->actingAs($user);

    visit('/you')
        ->on()->mobile()
        ->assertSee('What you play not said yet')
        ->click('a[href="/you/about"]')
        ->assertSee('Helps people running sets think of you.')
        ->click('[aria-label="What you play"] button:nth-child(4)')
        ->assertSee('✓ Saved')
        ->type('[autocomplete="off"]', 'Harmonica')
        ->click('[aria-label="Matching parts"] button[type="submit"]')
        ->assertAttribute('[aria-label="What you play"] button:nth-child(7)', 'aria-pressed', 'true')
        ->screenshot(filename: 'what-you-play')
        ->assertNoJavaScriptErrors();

    expect($user->person->parts()->orderBy('position')->pluck('name')->all())->toBe(['Bass', 'Harmonica']);
});

it('titles each page under You on the desk, with a way back to You', function (): void {
    $this->actingAs(User::factory()->create());

    foreach (['/you/details' => 'Your details', '/you/about' => 'About you', '/you/notifications' => 'Notifications'] as $path => $title) {
        visit('/you')
            ->on()->mobile()
            ->click("a[href=\"{$path}\"]")
            ->assertPathIs($path)
            ->assertPresent("h1:text-is('{$title}')")
            ->click('main a[href="/you"]')
            ->assertPathIs('/you')
            ->assertPresent("h1:text-is('You')")
            ->assertNoJavaScriptErrors();
    }
});
