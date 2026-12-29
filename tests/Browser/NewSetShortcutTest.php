<?php

use App\Models\Jam;
use App\Models\Set;
use App\Models\User;

it('opens Start a new set from the + beside a jam’s title, and brings it on screen', function (): void {
    $user = User::factory()->create();
    $jam = Jam::factory()->create(['name' => 'Friday jam', 'starts_on' => today()->addWeek()]);
    foreach (range(1, 6) as $position) {
        Set::factory()->for($jam)->create(['name' => "Set {$position}", 'position' => $position]);
    }
    $this->actingAs($user);

    $page = visit("/jams/{$jam->id}")
        ->on()->mobile()
        ->click('button[aria-label="Start a new set"]')
        ->assertPresent('form[aria-label="New set"]')
        ->wait(1);

    expect($page->script('(() => { const box = document.querySelector(\'form[aria-label="New set"]\').getBoundingClientRect(); return box.top >= 0 && box.bottom <= window.innerHeight; })()'))->toBeTrue();
    $page->assertNoJavaScriptErrors();
});

it('plans a set from the + beside Sets, from any filter', function (): void {
    $this->actingAs(User::factory()->create());

    visit('/sets')
        ->on()->mobile()
        ->click('[role="tab"]:has-text("Everyone")')
        ->click('button[aria-label="Plan a set"]')
        ->assertPresent('form[aria-label="New set"]')
        ->assertNoJavaScriptErrors();
});

it('has no + on a finished jam', function (): void {
    $this->actingAs(User::factory()->create());
    $jam = Jam::factory()->finished()->create(['name' => 'Friday jam']);

    visit("/jams/{$jam->id}")
        ->on()->mobile()
        ->assertSee('Friday jam')
        ->assertMissing('button[aria-label="Start a new set"]');
});

it('puts the + at the top right of the page, on the row with Jams, just left of Search everything, whatever the name', function (): void {
    $this->actingAs(User::factory()->create());
    $jam = Jam::factory()->create(['name' => 'Shred The Jamuary Blues', 'starts_on' => today()->addWeek()]);

    $page = visit("/jams/{$jam->id}")->on()->mobile()->assertSee('Shred The Jamuary Blues');

    $place = $page->script(<<<'JS'
        (() => {
            const plus = document.querySelector('button[aria-label="Start a new set"]').getBoundingClientRect();
            const back = [...document.querySelectorAll('a[href="/jams"]')].map((link) => link.getBoundingClientRect()).filter((box) => box.height > 0).sort((a, b) => a.top - b.top)[0];
            const middle = (box) => box.top + box.height / 2;
            const search = document.querySelector('.stays-put-live button[aria-label="Search everything"]').getBoundingClientRect();
            return {
                topGap: Math.abs(Math.round(middle(plus) - middle(back))),
                searchTopGap: Math.abs(Math.round(middle(plus) - middle(search))),
                gapToSearch: Math.round(search.left - plus.right),
                rightGap: Math.round(window.innerWidth - search.right),
            };
        })()
        JS);

    expect($place['topGap'])->toBeLessThan(10)
        ->and($place['searchTopGap'])->toBeLessThan(10)
        ->and($place['gapToSearch'])->toBeGreaterThanOrEqual(0)->toBeLessThan(16)
        ->and($place['rightGap'])->toBeLessThan(16);
});
