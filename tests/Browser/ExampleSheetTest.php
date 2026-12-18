<?php

use App\Models\User;

it('lets someone sign up on the example sheet, with their parts on one note, and undo taking one off', function (): void {
    $this->actingAs(User::factory()->create());

    visit('/jams')
        ->assertSee('Example sheet')
        ->click('[aria-label="Sign up for guitar on Valerie"]')
        ->assertPresent('[aria-label="Your parts on Valerie: backing vocals, guitar and bass"]')
        ->click('[aria-label="Your parts on Valerie: backing vocals, guitar and bass"]')
        ->click('[aria-label="Take your name off guitar on Valerie"]')
        ->assertSee('Took your name off guitar on Valerie')
        ->assertPresent('[aria-label="Your parts on Valerie: backing vocals and bass"]')
        ->click('Undo')
        ->assertPresent('[aria-label="Your parts on Valerie: backing vocals, guitar and bass"]')
        ->assertSee('Asked Jo')
        ->click("I'm in")
        ->assertPresent('[aria-label="Take your name off bass on Superstition"]')
        ->screenshot(filename: 'example-sheet')
        ->assertNoJavaScriptErrors();
});
