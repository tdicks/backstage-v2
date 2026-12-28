<?php

use App\Models\Jam;
use App\Models\Part;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\Song;
use App\Models\User;

it("unfolds a set's people on Home, then opens everyone on Who's playing", function (): void {
    $jo = User::factory()->create();
    $jo->person->parts()->sync(Part::query()->where('key', 'keys')->pluck('id'));
    $jam = Jam::factory()->create(['name' => 'Friday jam', 'starts_on' => now()->addDays(3)->toDateString()]);
    $runner = Person::factory()->account()->create(['name' => 'Sofie Wren']);
    $set = Set::factory()->for($jam)->create(['name' => 'Pop punk', 'owner_person_id' => $runner->id]);
    $song = SetSong::factory()->for($set)->for(Song::factory()->create(['title' => 'All the Small Things']))->create();
    Slot::factory()->for($song)->forPart('keys')->free()->create(['position' => 1]);
    foreach (['Ana Ruiz', 'Ben Ode', 'Cara Tan', 'Dev Patel', 'Eli Shaw', 'Fay Kerr', 'Gus Lowe', 'Hal Ince', 'Isla Grant', 'Kit Moss', 'Mae Lin'] as $index => $name) {
        Slot::factory()->for($song)->forPart($name === 'Ben Ode' ? 'drums' : 'vocals')->takenBy(Person::factory()->account()->create(['name' => $name]))->create(['position' => $index + 2]);
    }
    $this->actingAs($jo);

    visit('/')
        ->on()->mobile()
        ->assertSee('Parts you could play')
        ->click('button:has-text("Sofie, Ana and 10 others")')
        ->assertSee('Isla Grant')
        ->assertDontSee('Kit Moss')
        ->screenshot(fullPage: false, filename: 'whos-playing-unfolded')
        ->click('a:text-is("All 12 playing ›")')
        ->assertSee('Who’s playing')
        ->assertSee('Runs the set')
        ->assertSee('Kit Moss')
        ->screenshot(fullPage: false, filename: 'whos-playing-page')
        ->click('[role="tab"]:has-text("Drums")')
        ->assertSee('1 person on drums')
        ->assertDontSee('Ana Ruiz');
});
