<?php

use App\Models\User;

it('lets someone sign up on the example sheet and undo taking their name off', function (): void {
    $this->actingAs(User::factory()->create());

    visit('/sheets')
        ->assertSee('Example sheet')
        ->click('[aria-label="Sign up for guitar on Valerie, one of your parts"]')
        ->assertPresent('[aria-label="Take your name off guitar on Valerie"]')
        ->click('[aria-label="Take your name off guitar on Valerie"]')
        ->assertSee('Took your name off Valerie')
        ->click('Undo')
        ->assertPresent('[aria-label="Take your name off guitar on Valerie"]')
        ->assertSee('Asked Jo')
        ->click("I'm in")
        ->assertPresent('[aria-label="Take your name off bass on Superstition"]')
        ->screenshot(filename: 'example-sheet')
        ->assertNoJavaScriptErrors();
});
