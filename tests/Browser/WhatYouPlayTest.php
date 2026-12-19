<?php

use App\Models\User;

it('says what you play from You, tapping parts and writing one in', function (): void {
    $user = User::factory()->create();
    $this->actingAs($user);

    visit('/you')
        ->on()->mobile()
        ->assertSee('Not said yet')
        ->click('a[href="/you/plays"]')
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
