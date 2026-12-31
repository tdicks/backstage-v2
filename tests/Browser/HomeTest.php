<?php

use App\Enums\NoticeType;
use App\Models\Jam;
use App\Models\Notice;
use App\Models\Part;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\Song;
use App\Models\SwapAsk;
use App\Models\User;

it('answers an ask from Home, sees what changed, and the Home tab counts what needs you', function (): void {
    $jo = User::factory()->create();
    $jo->person->update(['name' => 'Jo']);
    $jo->person->parts()->sync(Part::query()->where('key', 'keys')->pluck('id'));
    $sam = User::factory()->create();
    $sam->person->update(['name' => 'Sam']);
    $jam = Jam::factory()->create(['name' => 'Friday jam', 'starts_on' => now()->addDays(3)->toDateString()]);
    $set = Set::factory()->for($jam)->create(['name' => "Priya's set"]);
    $setSong = SetSong::factory()->for($set)->for(Song::factory()->create(['title' => 'Valerie']))->create();
    $bass = Slot::factory()->for($setSong)->forPart('bass')->takenBy($jo->person)->create(['position' => 1]);
    // Not on Valerie (you're on it already), so it's another song that needs keys.
    Slot::factory()->for(SetSong::factory()->for($set)->for(Song::factory()->create(['title' => 'Rehab']))->create(['position' => 2]))->forPart('keys')->free()->create();
    SwapAsk::factory()->for($bass)->create(['person_id' => $sam->person->id]);
    Notice::factory()->for($jo->person)->create(['data' => ['actor' => 'Dan', 'part' => 'Drums', 'song' => 'Hey Ya!', 'jam_id' => $jam->id]]);
    $this->actingAs($jo);

    visit('/')
        ->on()->mobile()
        ->assertSee('Sam asked for your bass on Valerie')
        ->assertSee('Dan removed you from drums on Hey Ya!')
        ->assertSee('Parts you could play')
        ->assertPresent('button[aria-label="Sign up for keys on Rehab"]')
        ->assertPresent('nav a[data-needs-you="1"]')
        ->screenshot(filename: 'home-needs-you')
        ->click('Let Sam have bass')
        ->assertSee("Sam's on bass now")
        ->assertSee('You let Sam have bass on Valerie')
        ->assertNoJavaScriptErrors();

    expect($bass->fresh()->person_id)->toBe($sam->person->id)
        ->and(Notice::query()->where('person_id', $sam->person->id)->sole()->text())->toBe('Jo let you have bass on Valerie');
});

it('shows notifications as a timeline, and moves what you saw under Earlier once you leave Home (agreed 2026-12-29)', function (): void {
    $jo = User::factory()->create();
    $jo->person->update(['name' => 'Jo']);
    $priya = User::factory()->create();
    $priya->person->update(['name' => 'Priya']);
    $jam = Jam::factory()->create(['name' => 'Friday jam', 'starts_on' => now()->addDays(3)->toDateString()]);
    $set = Set::factory()->for($jam)->create(['name' => 'Heavy hour', 'owner_person_id' => $jo->person->id]);
    Notice::factory()->for($jo->person)->create(['type' => NoticeType::SignedUp, 'data' => [
        'set' => 'Heavy hour', 'set_id' => $set->id, 'jam' => 'Friday jam', 'jam_id' => $jam->id,
        'sign_ups' => [['name' => 'Priya', 'person_id' => $priya->person->id, 'part' => 'Lead guitar', 'song' => 'Enter Sandman']],
    ]]);
    $this->actingAs($jo);

    $page = visit('/')
        ->on()->mobile()
        ->assertSee('SINCE YOUR LAST VISIT')
        ->assertSee('Priya signed up for lead guitar on Enter Sandman')
        ->assertSee('Your set · Heavy hour')
        ->assertDontSee('Clear')
        ->screenshot(filename: 'home-timeline')
        ->click('nav a[href="/sets"]:visible')
        ->assertPathIs('/sets')
        // The address changes before Sets has loaded; until it shows, Home hasn't been left.
        ->assertVisible('input[placeholder="Find a set or a song"]')
        ->click('nav a[href="/"]:visible')
        ->assertSee('EARLIER')
        ->assertSee('Priya signed up for lead guitar on Enter Sandman')
        ->assertNoJavaScriptErrors();

    expect(Notice::query()->where('person_id', $jo->person->id)->sole()->read_at)->not->toBeNull();
});

it('puts what’s happening down the right on a laptop, and keeps the phone order (agreed 2026-12-29)', function (): void {
    $jo = User::factory()->create();
    $jo->person->update(['name' => 'Jo']);
    Jam::factory()->create(['name' => 'Friday jam', 'starts_on' => now()->addDays(3)->toDateString()]);
    Notice::factory()->for($jo->person)->create(['data' => ['actor' => 'Dan', 'part' => 'Drums', 'song' => 'Hey Ya!']]);
    $this->actingAs($jo);
    $where = <<<'JS'
        (() => {
            const box = (id) => document.getElementById(id).closest('section').getBoundingClientRect();
            const happening = box('whats-happening'), next = box('next-jam');
            return { beside: happening.left > next.right, above: happening.bottom <= next.top };
        })()
        JS;

    $laptop = visit('/')->resize(1440, 900)->assertSee('What’s happening')->assertSee('Next jam');
    expect($laptop->script($where))->toBe(['beside' => true, 'above' => false]);

    $phone = visit('/')->on()->mobile()->assertSee('What’s happening')->assertNoJavaScriptErrors();
    expect($phone->script($where))->toBe(['beside' => false, 'above' => true]);
});

it('says why a song is suggested in a purple bubble from its ?, over the card, on screen, and a tap elsewhere closes it (agreed 2026-12-31)', function (): void {
    $jo = User::factory()->create();
    $jo->person->parts()->sync(Part::query()->where('key', 'bass')->pluck('id'));
    $set = Set::factory()->for(Jam::factory()->create(['starts_on' => now()->addDays(3)->toDateString()]))->create(['name' => 'Early doors']);
    $song = SetSong::factory()->for($set)->for(Song::factory()->create(['title' => 'Superstition', 'is_standard' => true]))->create();
    Slot::factory()->for($song)->forPart('bass')->free()->create();
    $this->actingAs($jo);
    $where = <<<'JS'
        (() => {
            const bubble = document.querySelector('[role="tooltip"]');
            const mark = document.querySelector('button[aria-label="Why Superstition is suggested"] span').getBoundingClientRect();
            if (bubble === null) return { open: false, free: document.querySelector('button[aria-label^="Sign up for bass"]').getBoundingClientRect().top };
            const box = bubble.getBoundingClientRect();
            return { open: true, text: bubble.textContent, above: box.bottom <= mark.top, onScreen: box.left >= 0 && box.right <= innerWidth, free: document.querySelector('button[aria-label^="Sign up for bass"]').getBoundingClientRect().top };
        })()
        JS;

    $page = visit('/')->on()->mobile()->assertSee('Superstition');
    $closed = $page->script($where);
    $page->click('button[aria-label="Why Superstition is suggested"]');
    $open = $page->script($where);
    expect($open)->toMatchArray(['open' => true, 'text' => 'A standard', 'above' => true, 'onScreen' => true])
        ->and($open['free'])->toBe($closed['free']); // nothing in the card moves

    $page->click('#gaps');
    expect($page->script($where)['open'])->toBeFalse();
    $page->assertNoJavaScriptErrors();
});
