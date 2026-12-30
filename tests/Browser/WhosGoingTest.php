<?php

use App\Models\Attendance;
use App\Models\Jam;
use App\Models\Part;
use App\Models\Person;
use App\Models\User;

it("unfolds who's going in place, then opens everyone on Who's going, filtered by a part", function (): void {
    $user = User::factory()->create();
    $jam = Jam::factory()->create(['name' => 'Friday jam', 'starts_on' => now()->addDays(3)->toDateString(), 'start_time' => '20:00']);
    Attendance::factory()->for($jam)->for($user->person)->create();
    $drums = Part::query()->where('key', 'drums')->sole();
    foreach (['Ana Ruiz', 'Ben Ode', 'Cara Tan', 'Dev Patel', 'Eli Shaw', 'Fay Kerr', 'Gus Lowe', 'Hal Ince', 'Isla Grant', 'Kit Moss', 'Mae Lin', 'Ned Vance'] as $name) {
        $person = Person::factory()->account()->create(['name' => $name]);
        if (in_array($name, ['Ben Ode', 'Ned Vance'], true)) {
            $person->parts()->attach($drums);
        }
        Attendance::factory()->for($jam)->for($person)->create(['arriving_at' => $name === 'Ben Ode' ? '20:30' : null]);
    }
    $this->actingAs($user);

    $page = visit('/jams')
        ->on()->mobile()
        ->assertSee('✓ Going')
        ->click('button:has-text("13 going")')
        ->assertSee('Isla Grant')
        ->assertDontSee('Kit Moss')
        ->screenshot(fullPage: false, filename: 'whos-going-unfolded')
        ->click('a:text-is("All 13 going ›")')
        ->assertSee('Who’s going')
        ->assertSee('Kit Moss')
        ->assertSee('from about 8:30pm')
        ->screenshot(fullPage: false, filename: 'whos-going-page');

    $page->click('[role="tab"]:has-text("Drums")')
        ->assertSee('2 going who play drums')
        ->assertDontSee('Ana Ruiz')
        ->click('a:text-is("Ned Vance")')
        ->assertSee('Plays drums')
        ->click('button:has-text("Who’s going")')
        ->assertSee('2 going who play drums');
});

it("puts which parts on the left on a laptop and the people in two columns on the right, one column on a phone (agreed 2026-12-30, board Q)", function (): void {
    $user = User::factory()->create();
    $jam = Jam::factory()->create(['name' => 'Friday jam', 'starts_on' => now()->addDays(3)->toDateString()]);
    Attendance::factory()->for($jam)->for($user->person)->create();
    foreach (['Ana Ruiz', 'Ben Ode', 'Cara Tan'] as $name) {
        $person = Person::factory()->account()->create(['name' => $name]);
        $person->parts()->attach(Part::query()->where('key', 'drums')->sole());
        Attendance::factory()->for($jam)->for($person)->create();
    }
    $this->actingAs($user);
    $where = <<<'JS'
        (() => {
            const parts = document.querySelector('[role="tablist"][aria-label="Parts"]').getBoundingClientRect();
            const [first, second] = [...document.querySelectorAll('ul[aria-label="Going"] > li')].map((row) => row.getBoundingClientRect());
            return { beside: first.left > parts.right, twoAcross: Math.abs(first.top - second.top) < 2 && second.left > first.right };
        })()
        JS;

    $laptop = visit("/jams/{$jam->id}/going")->resize(1440, 900)->assertSee('Cara Tan');
    expect($laptop->script($where))->toBe(['beside' => true, 'twoAcross' => true]);

    $phone = visit("/jams/{$jam->id}/going")->on()->mobile()->assertSee('Cara Tan');
    expect($phone->script($where))->toBe(['beside' => false, 'twoAcross' => false]);
    $phone->assertNoJavaScriptErrors();
});
