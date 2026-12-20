<?php

use App\Models\Jam;
use App\Models\Set;
use App\Models\Song;
use App\Models\User;

it('lets a member start a set, name it, add a song and rub out a part', function (): void {
    $user = User::factory()->create();
    $user->person->update(['name' => 'Sam']);
    $jam = Jam::factory()->create(['name' => 'Friday jam']);
    Song::factory()->create(['title' => 'Valerie', 'artist' => 'Amy Winehouse']);
    $this->actingAs($user);

    $page = visit("/jams/{$jam->id}")
        ->click('internal:text="+ Start a new set"s')
        ->assertSee("Started Sam's set")
        ->assertValue('[aria-label="Set name"]', "Sam's set")
        ->type('[aria-label="Set name"]', 'Soul corner')
        ->keys('[aria-label="Set name"]', 'Enter')
        ->click('internal:text="+ Add a song"s')
        ->type('input[placeholder="Type a song or who it\'s by"]', 'vale')
        ->click('[aria-label="Add Valerie by Amy Winehouse"]')
        ->assertSee('Added Valerie')
        ->click('Done')
        ->click('[aria-expanded="false"]:has-text("Valerie")')
        ->click('button:text-is("− Take a part off")')
        ->click('[aria-label="Rub out drums"]')
        ->assertSee('Rubbed out drums on Valerie')
        ->click('[aria-expanded="false"]:has-text("Valerie")')
        ->assertAttributeContains('a[href*="songsterr.com"]', 'href', 'pattern=Valerie')
        ->screenshot(filename: 'starting-a-set')
        ->assertNoJavaScriptErrors();

    $set = Set::query()->sole();
    expect($set->name)->toBe('Soul corner')
        ->and($set->setSongs()->sole()->slots()->with('part')->get()->pluck('part.key')->all())
        ->toEqualCanonicalizing(['vocals', 'lead_guitar', 'bass']);
});

it("doesn't offer a new set once the jam has closed sign-ups", function (): void {
    $jam = Jam::factory()->notTakingNames()->create(['name' => 'Friday jam']);
    $this->actingAs(User::factory()->create());

    visit("/jams/{$jam->id}")
        ->assertSee('Friday jam')
        ->assertDontSee('Start a new set')
        ->assertNoJavaScriptErrors();
});
