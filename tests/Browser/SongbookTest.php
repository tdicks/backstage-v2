<?php

use App\Actions\Songbook\LookUpSongDetails;
use App\Models\Attendance;
use App\Models\Capability;
use App\Models\Jam;
use App\Models\Part;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Song;
use App\Models\User;

it('finds a song, says what you can play on it and adds it to your set', function (): void {
    $user = User::factory()->create();
    $user->person->update(['name' => 'Sam']);
    $bass = Part::query()->where('key', 'bass')->sole();
    $user->person->parts()->attach($bass);
    $superstition = Song::factory()->create(['title' => 'Superstition', 'artist' => 'Stevie Wonder', 'duration_seconds' => 266]);
    Song::factory()->standard()->create(['title' => 'Valerie', 'artist' => 'Amy Winehouse']);
    $kerry = User::factory()->create()->person;
    $kerry->update(['name' => 'Kerry']);
    Capability::factory()->create(['person_id' => $kerry->id, 'song_id' => $superstition->id, 'part_id' => $bass->id]);
    SetSong::factory()->for(Set::factory()->for(Jam::factory()->finished()->create(['name' => 'Friday jam']))->create(['name' => 'Soul corner']))
        ->create(['song_id' => $superstition->id, 'played_at' => now()->subMonth()]);
    $set = Set::factory()->for(Jam::factory()->create(['name' => 'January jam']))->create(['owner_person_id' => $user->person->id, 'name' => 'Funk hour']);
    $this->actingAs($user);

    visit('/songbook')
        ->on()->mobile()
        ->assertSee('Valerie')
        ->type('input[placeholder="Find a song or artist"]', 'stevie')
        ->assertSee('Performed once · 1 know this')
        ->assertDontSee('Valerie')
        ->screenshot(filename: 'songbook-list')
        ->click('a[href^="/songbook/"]:has-text("Superstition")')
        ->assertSee('Who knows this song')
        ->click('section:has(h2:text-is("What you play")) button:text-is("Bass")')
        ->assertSee('You can play Superstition on bass')
        ->click('button:text-is("+ Add to one of your sets")')
        ->click('[aria-label="Add to Funk hour"]')
        ->assertSee('Added Superstition to Funk hour')
        ->screenshot(filename: 'songbook-song')
        ->assertNoJavaScriptErrors();

    expect(Capability::query()->where('person_id', $user->person->id)->sole()->part_id)->toBe($bass->id)
        ->and($set->setSongs()->sole()->song_id)->toBe($superstition->id);
});

it('has no Suggested tab, even for admins (removed 2026-12-29)', function (): void {
    $this->actingAs(User::factory()->admin()->create());
    Song::factory()->create(['title' => 'Ace of Spades', 'artist' => 'Motörhead']);

    visit('/songbook')
        ->on()->mobile()
        ->assertSee('Ace of Spades')
        ->assertDontSee('Suggested')
        ->assertNoJavaScriptErrors();
});

it('says what you play under who knows it, and finds what the people here tonight know', function (): void {
    $user = User::factory()->create();
    $part = fn (string $key): Part => Part::query()->where('key', $key)->sole();
    $jam = Jam::factory()->inSession()->create(['name' => 'Friday jam']);
    $jo = User::factory()->create()->person;
    $jo->update(['name' => 'Jo']);
    Attendance::factory()->checkedIn()->create(['jam_id' => $jam->id, 'person_id' => $user->person->id]);
    Attendance::factory()->checkedIn()->create(['jam_id' => $jam->id, 'person_id' => $jo->id]);
    $song = Song::factory()->standard()->create(['title' => 'I Believe in a Thing Called Love', 'artist' => 'The Darkness']);
    $song->usualParts()->attach([
        $part('vocals')->id => ['position' => 1],
        $part('lead_guitar')->id => ['position' => 2],
        $part('bass')->id => ['position' => 3],
        $part('drums')->id => ['position' => 4],
    ]);
    foreach (['vocals', 'lead_guitar', 'bass'] as $key) {
        Capability::factory()->create(['person_id' => $jo->id, 'song_id' => $song->id, 'part_id' => $part($key)->id]);
    }
    Capability::factory()->create(['person_id' => $user->person->id, 'song_id' => $song->id, 'part_id' => $part('drums')->id]);
    $this->actingAs($user);

    visit('/songbook')
        ->on()->mobile()
        ->assertSee('Never performed · 2 know this')
        ->assertSee('✓ You play drums')
        ->assertDontSee('can play this')
        ->click('[role="tab"]:has-text("Here tonight")')
        ->assertSee('Counting the 2 people here.')
        ->assertSee('2 here know this · full band')
        ->screenshot(filename: 'songbook-tonight')
        ->assertNoJavaScriptErrors();
});

it('jumps to a letter not loaded yet, and changes the order from the word beside the count', function (): void {
    $this->actingAs(User::factory()->create());
    foreach (range(1, 55) as $number) {
        Song::factory()->create(['title' => sprintf('Apple %02d', $number), 'artist' => 'The Testers']);
    }
    $zebra = Song::factory()->create(['title' => 'Zebra', 'artist' => 'Stripes']);
    SetSong::factory()->for(Set::factory()->for(Jam::factory()->finished()))->create(['song_id' => $zebra->id, 'played_at' => now()->subWeek()]);

    $page = visit('/songbook')
        ->on()->mobile()
        ->assertSee('56 songs')
        ->assertSee('Apple 01')
        ->assertDontSee('Zebra')
        ->click('[aria-label="Jump to Z"]')
        ->assertSee('Zebra')
        ->screenshot(filename: 'songbook-letters');

    // Z is last, so the page scrolls as far as it goes and its heading comes on screen. The scroll
    // follows the songs arriving, so give it a moment rather than reading it once.
    $scrolled = 0;
    foreach (range(1, 30) as $attempt) {
        $scrolled = $page->script('window.scrollY');

        if ($scrolled > 2000) {
            break;
        }

        usleep(100_000);
    }

    expect($scrolled)->toBeGreaterThan(2000)
        ->and($page->script('document.getElementById("songbook-letter-Z").getBoundingClientRect().top < window.innerHeight'))->toBeTrue();

    $page->click('[aria-label="Order: A–Z"]')
        ->click('[aria-label="Order"] button:text-is("Top performed")')
        ->assertPresent('[aria-label="Order: Top performed"]')
        ->assertMissing('[aria-label="Jump to a letter"]')
        ->assertSee('Performed once')
        ->screenshot(filename: 'songbook-order')
        ->assertNoJavaScriptErrors();

    expect($page->script('new URL(location.href).searchParams.get("order")'))->toBe('played')
        ->and($page->script('document.querySelector("main a[href^=\\"/songbook/\\"]").textContent'))->toContain('Zebra');
});

it('comes back to the same tab, search and place after opening a song', function (): void {
    $this->actingAs(User::factory()->create());
    foreach (range(1, 30) as $number) {
        Song::factory()->standard()->create(['title' => sprintf('Blues %02d', $number), 'artist' => 'The Testers']);
    }
    Song::factory()->create(['title' => 'Blues not a standard', 'artist' => 'The Testers']);

    $page = visit('/songbook')
        ->on()->mobile()
        ->click('[role="tab"]:has-text("Standards")')
        ->type('input[placeholder="Find a song or artist"]', 'blues')
        ->assertSee('Blues 30')
        ->assertDontSee('Blues not a standard');

    // Let the list finish fading in over its placeholders.
    $page->script('new Promise((resolve) => setTimeout(resolve, 400))');
    $page->script('[...document.querySelectorAll("a[href^=\"/songbook/\"]")].find((a) => a.textContent.includes("Blues 25")).scrollIntoView({ block: "center" })');
    $scrolledTo = $page->script('Math.round(window.scrollY)');
    expect($scrolledTo)->toBeGreaterThan(300);

    $page->click('a[href^="/songbook/"]:has-text("Blues 25")')
        ->assertSee('Who knows this song')
        ->click('button:text-is("Songbook")')
        ->assertSee('Blues 25')
        ->assertValue('input[placeholder="Find a song or artist"]', 'blues')
        ->assertAttribute('[role="tab"]:has-text("Standards")', 'aria-selected', 'true')
        ->assertNoJavaScriptErrors();

    expect(abs($page->script('Math.round(window.scrollY)') - $scrolledTo))->toBeLessThan(40);
});

it('lists the sets a song is coming up on and was played in, and opens one (agreed 2026-12-29)', function (): void {
    $this->actingAs(User::factory()->create());
    $song = Song::factory()->create(['title' => 'Superstition', 'artist' => 'Stevie Wonder']);
    SetSong::factory()->for(Set::factory()->for(Jam::factory()->create(['name' => 'January jam']))->create(['name' => 'Funk hour']))->create(['song_id' => $song->id]);
    SetSong::factory()->for(Set::factory()->for(Jam::factory()->finished()->create(['name' => 'Friday jam']))->create(['name' => 'Soul corner']))
        ->create(['song_id' => $song->id, 'played_at' => now()->subMonth()]);

    visit("/songbook/{$song->id}")
        ->on()->mobile()
        ->assertSee('Played once')
        ->assertSee('Soul corner')
        ->assertDontSee('Parts for this song')
        ->click('a:has-text("Funk hour")')
        ->assertPresent('[aria-label="About Funk hour"]')
        ->assertPathBeginsWith('/sets/')
        ->assertNoJavaScriptErrors();
});

it('lays a song out in two columns on a laptop, the song on the left and the rest on the right, and stacks them on a phone (agreed 2026-12-30)', function (): void {
    $song = Song::factory()->create(['title' => 'Valerie', 'artist' => 'Amy Winehouse']);
    $this->actingAs(User::factory()->create());
    $where = <<<'JS'
        (() => {
            const about = document.querySelector('section[aria-label="About Valerie"]').getBoundingClientRect();
            const heading = [...document.querySelectorAll('h2')].find((h) => h.textContent.includes('What you play')).getBoundingClientRect();
            return { beside: heading.left > about.right, under: heading.top > about.bottom };
        })()
        JS;

    $laptop = visit("/songbook/{$song->id}")->resize(1440, 900)->assertSee('Who knows this song');
    expect($laptop->script($where))->toBe(['beside' => true, 'under' => false]);

    $phone = visit("/songbook/{$song->id}")->on()->mobile()->assertSee('Who knows this song');
    expect($phone->script($where))->toBe(['beside' => false, 'under' => true]);
    $phone->assertNoJavaScriptErrors();
});

it('puts finding, filters and the letters on the left on a laptop, with songs two across on the right (agreed 2026-12-30)', function (): void {
    foreach (['Back in Black', 'Billie Jean', 'Black Dog'] as $title) {
        Song::factory()->create(['title' => $title]);
    }
    $this->actingAs(User::factory()->create());
    $where = <<<'JS'
        (() => {
            const jump = document.querySelector('nav[aria-label="Jump to a letter"]').getBoundingClientRect();
            const songs = [...document.querySelectorAll('ul[aria-label="Songs under B"] > li')].map((song) => song.getBoundingClientRect());
            return { lettersLeftOfSongs: jump.right < songs[0].left, twoAcross: songs[1].left > songs[0].right && songs[1].top === songs[0].top };
        })()
        JS;

    $laptop = visit('/songbook')->resize(1440, 900)->assertSee('Black Dog');
    expect($laptop->script($where))->toBe(['lettersLeftOfSongs' => true, 'twoAcross' => true]);

    $phone = visit('/songbook')->on()->mobile()->assertSee('Black Dog');
    expect($phone->script($where))->toBe(['lettersLeftOfSongs' => false, 'twoAcross' => false]);
    $phone->assertNoJavaScriptErrors();
});

it('says a song’s genres and year first among its facts (agreed 2026-12-30)', function (): void {
    $this->actingAs(User::factory()->create());
    $song = Song::factory()->standard()->create(['title' => 'Superstition', 'artist' => 'Stevie Wonder', 'year' => 1972]);
    LookUpSongDetails::setGenres($song, ['Soul & Funk']);

    $page = visit("/songbook/{$song->id}")->on()->mobile()->assertSee('Soul & Funk · 1972');
    expect($page->script('document.querySelector(\'section[aria-label="About Superstition"] span.flex\').textContent'))->toBe('Soul & Funk · 1972');
    $page->assertNoJavaScriptErrors();
});
