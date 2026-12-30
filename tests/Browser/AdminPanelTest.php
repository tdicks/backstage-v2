<?php

use App\Models\Attendance;
use App\Models\Jam;
use App\Models\Part;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\Song;
use App\Models\User;
use Illuminate\Support\Facades\DB;

it('lets an admin log in to the back office', function (): void {
    User::factory()->admin()->create(['email' => 'admin@example.com']);

    $page = visit('/admin/login')
        ->assertSee('Sign in')
        ->type('input[type="email"]', 'admin@example.com')
        ->type('input[type="password"]', 'password')
        ->click('button[type="submit"]');

    // Wait for the sign-in to land rather than a fixed time: CI runners can be slow.
    for ($tries = 0; $tries < 30 && $page->script('window.location.pathname') !== '/admin'; $tries++) {
        $page->wait(0.5);
    }

    $page->assertSee('Dashboard')
        ->assertPathIs('/admin')
        ->screenshot(filename: 'admin-dashboard')
        ->assertNoJavaScriptErrors();
});

it('shows members on a laptop and still works on a phone', function (): void {
    $this->actingAs(User::factory()->admin()->create(['name' => 'Priya Shah', 'email' => 'priya@example.com']));
    $jo = User::factory()->create(['name' => 'Jo Bloggs', 'email' => 'jo@example.com']);
    User::factory()->invitedBy($jo)->unverified()->create(['name' => 'Sam Taylor', 'email' => 'sam@example.com']);
    User::factory()->unverified()->create(['name' => 'Alex Moore', 'email' => 'alex@example.com', 'created_at' => now()->subDays(3)]);

    visit('/admin/members')
        ->assertSee('Email not confirmed')
        ->assertSee('Sam Taylor')
        ->assertSee('Locked out')
        ->screenshot(filename: 'admin-members')
        ->assertNoJavaScriptErrors();
});

it('fits the members list on a phone', function (): void {
    $this->actingAs(User::factory()->admin()->create(['name' => 'Priya Shah', 'email' => 'priya@example.com']));
    User::factory()->create(['name' => 'Jo Bloggs', 'email' => 'jo@example.com']);

    visit('/admin/members')
        ->on()->mobile()
        ->assertSee('Jo Bloggs')
        ->screenshot(filename: 'admin-members-phone')
        ->assertNoJavaScriptErrors();
});

it('links admins from You to the back office, and back again', function (): void {
    $this->actingAs(User::factory()->admin()->create());

    visit('/you')
        ->on()->mobile()
        ->assertSee('Members and the back office')
        ->click('a[href="/admin"]')
        ->assertPathIs('/admin')
        ->assertSee('Backstage admin')
        ->assertNoJavaScriptErrors();
});

it("doesn't show the admin link to members", function (): void {
    $this->actingAs(User::factory()->create());

    visit('/you')
        ->on()->mobile()
        ->assertSee('Your details')
        ->assertDontSee('Members and the back office');
});

it('shows parts with their clashes and who plays them', function (): void {
    $this->actingAs(User::factory()->admin()->create());
    Part::factory()->create(['name' => 'Sax', 'position' => 20]);
    Part::factory()->create(['name' => 'Saxophone', 'position' => 21]);
    Part::query()->where('key', 'drums')->sole()->setClashes([Part::query()->where('key', 'vocals')->value('id')]);

    visit('/admin/parts')
        ->assertSee('Default for new songs')
        ->assertSee('Saxophone')
        ->assertSee("Can't be played with: Vocals")
        ->screenshot(filename: 'admin-parts')
        ->assertNoJavaScriptErrors();
});

it('shows guest names once each, with who they look like', function (): void {
    $this->actingAs(User::factory()->admin()->create());
    $sam = User::factory()->create(['name' => 'Sam Taylor']);
    $sam->person->forceFill(['name' => 'Sam Taylor'])->save();

    foreach (['Big Dave', 'Big Dave', 'Sam', 'Kerry (sax)'] as $name) {
        $guest = Person::factory()->create(['name' => $name, 'user_id' => null]);
        Slot::factory()->for(SetSong::factory()->for(Set::factory()))->forPart('bass')->takenBy($guest)->create();
    }

    visit('/admin/guest-names')
        ->assertSee('Guest names')
        ->assertSee('Looks like Sam Taylor')
        ->assertSee('Kerry (sax)')
        ->screenshot(filename: 'admin-guest-names')
        ->assertNoJavaScriptErrors();
});

it('shows songs with how often they were played', function (): void {
    $this->actingAs(User::factory()->admin()->create());
    $valerie = Song::factory()->standard()->create(['title' => 'Valerie', 'artist' => 'Amy Winehouse']);
    Song::factory()->create(['title' => 'Valerie (Live)', 'artist' => 'Amy Winehouse']);
    Song::factory()->create(['title' => 'Superstition', 'artist' => 'Stevie Wonder']);
    SetSong::factory()->count(3)->for(Set::factory()->played())->played()->create(['song_id' => $valerie->id]);

    visit('/admin/songs')
        ->assertSee('Valerie (Live)')
        ->assertSee('Possible duplicates')
        ->assertSee('Standard')
        ->screenshot(filename: 'admin-songs')
        ->assertNoJavaScriptErrors();
});

it('shows a jam in the back office with who was there, its sets and its songs', function (): void {
    $this->actingAs(User::factory()->admin()->create());
    $jam = Jam::factory()->finished()->create(['name' => 'Christmas jam']);
    $jo = Person::factory()->account()->create(['name' => 'Jo Bloggs']);
    Attendance::factory()->checkedIn()->create(['jam_id' => $jam->id, 'person_id' => $jo->id]);
    SetSong::factory()->for(Set::factory()->for($jam)->create(['name' => 'Heavy hour']))
        ->create(['song_id' => Song::factory()->create(['title' => 'Paranoid'])->id]);

    visit('/admin/jams')
        ->assertSee('Christmas jam')
        ->assertSee('Finished')
        ->assertNoJavaScriptErrors();

    visit("/admin/jams/{$jam->id}/edit")
        ->assertSee('Who was there')
        ->assertSee('Jo Bloggs')
        ->screenshot(filename: 'admin-jam')
        ->assertNoJavaScriptErrors();
});

it('notes a clash in who plays, and lets an admin keep it', function (): void {
    $this->actingAs(User::factory()->admin()->create());
    $drums = Part::query()->where('key', 'drums')->valueOrFail('id');
    DB::table('part_conflicts')->insert(['part_id' => $drums, 'conflicting_part_id' => Part::query()->where('key', 'vocals')->valueOrFail('id')]);
    $jam = Jam::factory()->create(['name' => 'Friday jam']);
    $setSong = SetSong::factory()->for(Set::factory()->for($jam)->create(['name' => "Priya's set"]))
        ->create(['song_id' => Song::factory()->create(['title' => 'Superstition'])->id]);
    $jo = Person::factory()->account()->create(['name' => 'Jo Bloggs']);
    Slot::factory()->for($setSong)->forPart('drums')->create(['person_id' => $jo->id, 'position' => 1]);
    Slot::factory()->for($setSong)->forPart('vocals')->create(['person_id' => $jo->id, 'position' => 2]);

    visit("/admin/jams/{$jam->id}/edit?relation=2")
        ->assertSee('Superstition')
        ->click('.fi-ta-row .fi-icon-btn')
        ->click('.fi-dropdown-list-item:has-text("Who plays")')
        ->assertSee('Jo Bloggs is on vocals for this song, which clashes with drums. Saving keeps them on both.')
        ->screenshot(filename: 'admin-who-plays')
        ->assertNoJavaScriptErrors();
});

it('keeps Admin in a box of its own on You, between your pages and Log out, so it is not tapped by mistake (agreed 2026-12-30)', function (): void {
    $this->actingAs(User::factory()->admin()->create());

    $page = visit('/you')->on()->mobile()->assertSee('Preferences');

    expect($page->script('document.querySelector(\'ul[aria-label="Your account"]\').textContent.includes("Admin")'))->toBeFalse()
        ->and($page->script('document.querySelector(\'ul[aria-label="Back office"] a[href="/admin"]\') !== null'))->toBeTrue()
        ->and($page->script(<<<'JS'
            (() => {
                const top = (element) => element.getBoundingClientRect().top;
                const pages = document.querySelector('ul[aria-label="Your account"]');
                const admin = document.querySelector('ul[aria-label="Back office"]');
                const logOut = [...document.querySelectorAll('button')].find((button) => button.textContent.trim() === 'Log out');
                return top(pages) < top(admin) && top(admin) < top(logOut);
            })()
            JS))->toBeTrue();
    $page->assertNoJavaScriptErrors();
});
