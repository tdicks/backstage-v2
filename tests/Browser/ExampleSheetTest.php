<?php

use App\Models\User;

it('lets someone sign up on the example sheet, with a note per part, and undo taking one off', function (): void {
    $this->actingAs(User::factory()->create());

    visit('/jams')
        ->assertSee('Example sheet')
        ->click('[aria-label="Sign up for guitar on Valerie"]')
        ->click('[aria-label="Take guitar on Valerie"]')
        ->assertPresent('[aria-label="Take your name off guitar on Valerie"]')
        ->assertPresent('[aria-label="Take your name off bass on Valerie"]')
        ->click('[aria-label="Take your name off guitar on Valerie"]')
        ->click('[aria-label="Take my name off guitar on Valerie"]')
        ->assertSee('Removed you from guitar on Valerie')
        ->assertPresent('[aria-label="Sign up for guitar on Valerie"]')
        ->assertPresent('[aria-label="Take your name off bass on Valerie"]')
        ->click('Undo')
        ->assertPresent('[aria-label="Take your name off guitar on Valerie"]')
        ->assertSee('Asked Jo')
        ->click("I'm in")
        ->assertPresent('[aria-label="Take your name off bass on Superstition"]')
        ->screenshot(filename: 'example-sheet')
        ->assertNoJavaScriptErrors();
});
