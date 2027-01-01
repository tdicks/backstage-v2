<?php

use App\Models\Jam;
use App\Models\Part;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\Song;
use App\Models\User;

it('opens a set from Home at that set on the page, ringed (agreed 2026-12-28)', function (): void {
    $jo = User::factory()->create();
    $jo->person->parts()->sync(Part::query()->where('key', 'keys')->pluck('id'));
    $jam = Jam::factory()->create(['name' => 'Friday jam', 'starts_on' => now()->addDays(3)->toDateString()]);
    $soul = Set::factory()->for($jam)->create(['name' => 'Soul corner', 'position' => 1]);
    Slot::factory()->for(SetSong::factory()->for($soul)->for(Song::factory()->create(['title' => 'Hey Ya!']))->create())->forPart('keys')->free()->create();
    $priya = Set::factory()->for($jam)->create(['name' => "Priya Shah's set", 'position' => 2]);
    Slot::factory()->for(SetSong::factory()->for($priya)->for(Song::factory()->create(['title' => 'Valerie']))->create())->forPart('keys')->free()->create();
    $this->actingAs($jo);

    visit('/')
        ->on()->mobile()
        ->click("article[aria-label=\"Priya Shah's set\"] a")
        ->assertSee('Parts you could play')
        ->assertPresent("article#parts-set-{$priya->id}.set-arrived")
        ->assertNotPresent("article#parts-set-{$soul->id}.set-arrived")
        ->screenshot(filename: 'arrived')
        ->assertNoJavaScriptErrors();
});

it('opens from Home, signs you up from a note that stays put, and sorts by people (agreed 2026-12-28)', function (): void {
    $jo = User::factory()->create();
    $jo->person->update(['name' => 'Jo Reid']);
    $jo->person->parts()->sync(Part::query()->whereIn('key', ['keys', 'vocals'])->pluck('id'));
    $sam = Person::factory()->create(['name' => 'Sam Reid']);
    $jam = Jam::factory()->create(['name' => 'Friday jam', 'starts_on' => now()->addDays(3)->toDateString()]);
    $set = Set::factory()->for($jam)->create(['name' => "Priya Shah's set", 'position' => 1]);
    $superstition = SetSong::factory()->for($set)->for(Song::factory()->create(['title' => 'Superstition']))->create(['position' => 1]);
    Slot::factory()->for($superstition)->forPart('bass')->takenBy($sam)->create(['position' => 1]);
    $keys = Slot::factory()->for($superstition)->forPart('keys')->free()->create(['position' => 2]);
    Slot::factory()->for($superstition)->forPart('drums')->free()->create(['position' => 3]);
    foreach (['Valerie', 'Rehab', 'Respect'] as $index => $title) {
        Slot::factory()->for(SetSong::factory()->for($set)->for(Song::factory()->create(['title' => $title]))->create(['position' => $index + 2]))->forPart('vocals')->free()->create();
    }
    $soul = Set::factory()->for($jam)->create(['name' => 'Soul corner', 'position' => 2]);
    Slot::factory()->for(SetSong::factory()->for($soul)->for(Song::factory()->create(['title' => 'Hey Ya!']))->create())->forPart('drums')->free()->create();
    $this->actingAs($jo);

    $page = visit('/')
        ->on()->mobile()
        ->click('All 4 ›')
        ->assertSee('Parts you could play')
        ->assertSee('Friday jam')
        ->assertSee('Sam Reid')
        ->click('button[aria-label="Sign up for keys on Superstition"]')
        ->assertSee('Keys on Superstition is free');
    $page->screenshot(filename: 'parts-list-tray');
    $page->click('button[aria-label="Take keys on Superstition"]')
        ->assertSee("You're on keys for Superstition")
        ->assertPresent('[role="group"][aria-label="Keys, You"]')
        ->assertSee('Superstition')
        ->assertNoJavaScriptErrors();

    expect($keys->fresh()->person_id)->toBe($jo->person->id);

    // Opened again: Superstition is gone now you're on it, so only Soul corner needs drums.
    visit('/parts?part='.Part::query()->where('key', 'drums')->value('id').'&order=most')
        ->on()->mobile()
        ->assertSee('Most people')
        ->assertSee('Hey Ya!')
        ->assertDontSee('Superstition')
        ->assertNoJavaScriptErrors();
});

it('puts which parts on the left on a laptop and the sets on the right, one under another, and stacks them on a phone (agreed 2026-12-30)', function (): void {
    $jo = User::factory()->create();
    $jo->person->parts()->sync(Part::query()->where('key', 'keys')->pluck('id'));
    $jam = Jam::factory()->create(['name' => 'Friday jam', 'starts_on' => now()->addDays(3)->toDateString()]);
    foreach (['Soul corner', 'Late shift'] as $position => $name) {
        $set = Set::factory()->for($jam)->create(['name' => $name, 'position' => $position + 1]);
        Slot::factory()->for(SetSong::factory()->for($set)->for(Song::factory()->create())->create())->forPart('keys')->free()->create();
    }
    $this->actingAs($jo);
    $where = <<<'JS'
        (() => {
            const parts = document.querySelector('[role="tablist"][aria-label="Parts"]').getBoundingClientRect();
            const first = document.querySelector('article[aria-label="Soul corner"]').getBoundingClientRect();
            const second = document.querySelector('article[aria-label="Late shift"]').getBoundingClientRect();
            return { beside: first.left > parts.right, oneColumn: second.top > first.bottom };
        })()
        JS;

    $laptop = visit('/parts')->resize(1440, 900)->assertSee('Late shift');
    expect($laptop->script($where))->toBe(['beside' => true, 'oneColumn' => true]);

    $phone = visit('/parts')->on()->mobile()->assertSee('Late shift');
    expect($phone->script($where))->toBe(['beside' => false, 'oneColumn' => true]);
    $phone->assertNoJavaScriptErrors();
});

it('lists a set’s songs one under another on Home on a laptop, so titles and parts don’t clash (issue #7)', function (): void {
    $jo = User::factory()->create();
    $jo->person->parts()->sync(Part::query()->where('key', 'keys')->pluck('id'));
    $soul = Set::factory()->for(Jam::factory()->create(['starts_on' => now()->addDays(3)->toDateString()]))->create(['name' => 'Soul corner']);
    foreach (['Hey Ya!', 'Valerie'] as $title) {
        Slot::factory()->for(SetSong::factory()->for($soul)->for(Song::factory()->create(['title' => $title]))->create())->forPart('keys')->free()->create();
    }
    $this->actingAs($jo);

    $page = visit('/')->resize(1440, 900)->assertSee('Valerie');
    expect($page->script('(() => { const [first, second] = [...document.querySelectorAll(\'ul[aria-label="Songs in Soul corner"] > li\')].map((song) => song.getBoundingClientRect()); return second.top >= first.bottom - 1 && second.left === first.left; })()'))->toBeTrue();
    $page->assertNoJavaScriptErrors();
});

it('puts at most three notes to a row, under the song when they don’t fit beside it, so its words never squeeze (user decision 2026-12-31)', function (): void {
    $jo = User::factory()->create();
    $parts = ['vocals', 'lead_guitar', 'rhythm_guitar', 'bass', 'drums'];
    $jo->person->parts()->sync(Part::query()->whereIn('key', $parts)->pluck('id'));
    $set = Set::factory()->for(Jam::factory()->create(['starts_on' => now()->addDays(3)->toDateString()]))->create(['name' => 'Heavy hour']);
    $song = SetSong::factory()->for($set)->for(Song::factory()->create(['title' => 'Master of Puppets', 'artist' => 'Metallica']))->create();
    foreach ($parts as $position => $key) {
        Slot::factory()->for($song)->forPart($key)->free()->create(['position' => $position + 1]);
    }
    $this->actingAs($jo);
    $layout = <<<'JS'
        (() => {
            const row = document.querySelector('ul[aria-label="Songs in Heavy hour"] li');
            const notes = [...row.querySelectorAll('button[aria-label^="Sign up for"]')].map((note) => Math.round(note.getBoundingClientRect().top));
            const title = row.querySelector('b').getBoundingClientRect();
            const oneLineNotes = [...row.querySelectorAll('button[aria-label^="Sign up for"] span[lang]')].every((name) => name.getBoundingClientRect().height < 20);
            return { rows: [...new Set(notes)].map((top) => notes.filter((at) => at === top).length), titleOneLine: title.height < 30, oneLineNotes, inside: [...row.querySelectorAll('button')].every((note) => note.getBoundingClientRect().right <= row.getBoundingClientRect().right + 1) };
        })()
        JS;

    $phone = visit('/parts')->on()->mobile()->assertSee('Master of Puppets');
    expect($phone->script($layout))->toBe(['rows' => [3, 2], 'titleOneLine' => true, 'oneLineNotes' => true, 'inside' => true]);

    $laptop = visit('/parts')->resize(1440, 900)->assertSee('Master of Puppets');
    expect($laptop->script($layout))->toBe(['rows' => [3, 2], 'titleOneLine' => true, 'oneLineNotes' => true, 'inside' => true]);
});
