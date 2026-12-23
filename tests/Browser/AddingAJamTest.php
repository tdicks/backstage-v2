<?php

use App\Models\Jam;
use App\Models\User;
use App\Models\Venue;

it('lets an admin add a jam in place, pick a venue and open it in maps from the sheet', function (): void {
    $admin = User::factory()->admin()->create();
    Venue::factory()->create(['name' => 'The Crown', 'address' => '12 High St, Kingston']);
    $this->actingAs($admin);

    $page = visit('/jams')
        ->click('internal:text="+ New jam"s')
        ->assertSee('Members hear about this jam once added.')
        ->type('[aria-label="New jam"] input[type="time"]', '20:00')
        ->type('[aria-label="New jam"] input[type="date"]', '2027-01-15')
        ->click('Add jam')
        ->assertSee('Added Friday jam')
        ->click('The Crown')
        ->assertSee('Saved')
        ->screenshot(filename: 'adding-a-jam')
        ->click('Done')
        ->assertSeeIn('article[aria-label="Friday jam"]', '8pm')
        ->assertSeeIn('article[aria-label="Friday jam"]', 'The Crown')
        ->click('Friday jam')
        // The address and Maps are in the jam's details, behind its when-and-where row.
        ->click('header button[aria-expanded="false"]')
        ->assertSee('12 High St, Kingston')
        ->assertAttributeContains('a[href*="google.com/maps"]', 'href', 'query=The%20Crown')
        ->screenshot(filename: 'jam-venue')
        ->assertNoJavaScriptErrors();

    expect(Jam::query()->sole())
        ->name->toBe('Friday jam')
        ->starts_on->toDateString()->toBe('2027-01-15')
        ->startTimeForPeople()->toBe('20:00');
});

it("doesn't offer members a way to add or change jams", function (): void {
    Jam::factory()->create(['name' => 'Friday jam']);
    $this->actingAs(User::factory()->create());

    visit('/jams')
        ->assertSee('Friday jam')
        ->assertDontSee('+ New jam')
        ->click('Friday jam')
        ->click('header button[aria-expanded="false"]')
        ->assertSee('Share')
        ->assertDontSee('Close sign-ups')
        ->assertDontSee('Delete jam')
        ->assertNoJavaScriptErrors();
});
