<?php

use App\Models\Display;
use App\Models\Jam;
use App\Models\User;
use App\Models\Venue;

it('lets an admin add a jam in place, pick a venue and open it in maps from the sheet', function (): void {
    $admin = User::factory()->admin()->create();
    Venue::factory()->create(['name' => 'The Crown', 'address' => '12 High St, Kingston']);
    $this->actingAs($admin);

    $page = visit('/jams')
        ->on()->mobile()
        ->click('internal:text="+ New jam"s')
        ->assertSee('Members hear about this jam once added.');

    // On a phone the date and time boxes fit inside the card, side by side (fixed 2026-12-24).
    expect($page->script(<<<'JS'
        (() => {
            const card = document.querySelector('[aria-label="New jam"]').getBoundingClientRect();
            return [...document.querySelectorAll('[aria-label="New jam"] input[type="date"], [aria-label="New jam"] input[type="time"]')]
                .every((box) => box.getBoundingClientRect().right <= card.right);
        })()
        JS))->toBeTrue();

    $page
        ->type('[aria-label="New jam"] input[type="time"] >> nth=0', '20:00')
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
        ->click('header button[aria-expanded="false"]:not([aria-label="Jam options"])')
        ->assertSee('12 High St, Kingston')
        ->assertAttributeContains('a[href*="google.com/maps"]', 'href', 'query=The%20Crown')
        ->screenshot(filename: 'jam-venue')
        ->assertNoJavaScriptErrors();

    expect(Jam::query()->sole())
        ->name->toBe('Friday jam')
        // An end nobody touched follows the start, four hours on.
        ->endTimeForPeople()->toBe('00:00')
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
        ->assertMissing('[aria-label="Jam options"]')
        ->assertDontSee('Delete jam')
        ->assertNoJavaScriptErrors();
});

it("changes a jam's start time from its cog, offered 6pm, without opening the date picker", function (): void {
    $jam = Jam::factory()->create(['name' => 'Friday jam', 'starts_on' => today()->addWeek(), 'start_time' => null]);
    $this->actingAs(User::factory()->admin()->create());

    visit("/jams/{$jam->id}")
        ->on()->mobile()
        ->click('[aria-label="Jam options"]')
        ->click('button:has-text("When")')
        ->assertValue('input[name="start_time"]', '18:00')
        ->click('button[type="submit"]:has-text("Save")')
        ->assertSee('Changed the jam’s time')
        ->assertSee('6pm')
        ->assertNoJavaScriptErrors();

    expect($jam->fresh()->startTimeForPeople())->toBe('18:00');
});

it('points a jam at a display from its cog, for admins (agreed 2026-12-26)', function (): void {
    Display::factory()->create(['name' => 'Stage laptop']);
    $bar = Display::factory()->create(['name' => 'Bar TV']);
    $jam = Jam::factory()->create(['name' => 'Friday jam', 'starts_on' => today()->addWeek()]);
    $this->actingAs(User::factory()->admin()->create());

    visit("/jams/{$jam->id}")
        ->on()->mobile()
        ->click('[aria-label="Jam options"]')
        ->click('button:has-text("Live display")')
        ->click('button:text-is("Bar TV")')
        ->assertSee('Changed the live display')
        ->assertNoJavaScriptErrors();

    expect($jam->fresh()->display_id)->toBe($bar->id);
});
