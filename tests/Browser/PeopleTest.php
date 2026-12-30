<?php

use App\Models\Jam;
use App\Models\Part;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\Song;
use App\Models\User;
use Illuminate\Support\Facades\Storage;

it('finds who plays keys in People and opens their card, then one of their sets (agreed 2026-12-26)', function (): void {
    $sam = User::factory()->create();
    $sam->person->update(['name' => 'Sam Okafor']);
    $priya = User::factory()->create();
    $priya->person->update(['name' => 'Priya Shah']);
    $priya->person->forceFill(['bio' => 'Soul, funk and anything with a key change.'])->save();
    $priya->person->parts()->attach(Part::query()->whereIn('key', ['vocals', 'keys'])->pluck('id'));
    $lee = User::factory()->create();
    $lee->person->update(['name' => 'Lee Morgan']);
    $jam = Jam::factory()->create(['name' => 'Friday jam', 'starts_on' => today()->addDays(4)]);
    $set = Set::factory()->for($jam)->create(['name' => 'Soul corner', 'owner_person_id' => $priya->person->id]);
    $this->actingAs($sam);

    visit('/you')
        ->on()->mobile()
        ->click('a[href="/you/people"]')
        ->assertPresent("h1:text-is('People')")
        ->assertSee('Lee Morgan')
        ->click('[role="tab"]:has-text("Keys")')
        ->assertDontSee('Lee Morgan')
        ->click("a[href=\"/people/{$priya->person->id}\"]")
        ->assertPresent("h1:text-is('Priya Shah')")
        ->assertSee('Plays vocals, keys')
        ->assertSee('Soul, funk and anything with a key change.')
        ->assertSee('Friday jam')
        ->click("a[href=\"/sets/{$set->id}\"]")
        ->assertSee('Soul corner')
        ->assertNoJavaScriptErrors();
});

it('opens your own card from About you, with prompts for what is missing', function (): void {
    $sam = User::factory()->create();
    $sam->person->update(['name' => 'Sam Okafor']);
    $this->actingAs($sam);

    visit('/you/about')
        ->on()->mobile()
        ->click("a[href=\"/people/{$sam->person->id}\"]")
        ->assertPresent("h1:text-is('Sam Okafor')")
        ->assertSee('Add a photo')
        ->assertSee('Say what you play')
        ->assertSee('About you')
        ->assertNoJavaScriptErrors();
});

it('opens someone\'s card from their note on the sheet, with their photo on the way', function (): void {
    Storage::fake(config('filesystems.photos_disk'));
    $sam = User::factory()->create();
    $priya = User::factory()->create();
    $priya->person->update(['name' => 'Priya Shah']);
    $image = imagecreatetruecolor(64, 64);
    ob_start();
    imagewebp($image);
    Storage::disk(config('filesystems.photos_disk'))->put("photos/{$priya->person->id}/p.webp", (string) ob_get_clean());
    $priya->person->forceFill(['photo_path' => "photos/{$priya->person->id}/p.webp"])->save();
    $jam = Jam::factory()->create(['name' => 'Friday jam', 'starts_on' => today()->addDays(4)]);
    $set = Set::factory()->for($jam)->create(['name' => 'Soul corner', 'owner_person_id' => $priya->person->id]);
    Slot::factory()->for(SetSong::factory()->for($set)->for(Song::factory()->create(['title' => 'Valerie'])))->forPart('bass')->create(['person_id' => $priya->person->id]);
    $this->actingAs($sam);

    visit("/jams/{$jam->id}")
        ->on()->mobile()
        ->click('[aria-label^="Priya Shah on bass, Valerie"]')
        ->click('[role="group"][aria-label="Priya Shah\'s on bass"] a:text-is("Priya Shah")')
        ->assertPathIs("/people/{$priya->person->id}")
        ->assertPresent("img[src=\"/api/v1/people/{$priya->person->id}/photo?v=p\"]")
        ->assertSee('Soul corner')
        ->assertNoJavaScriptErrors();
});

it('opens a card from the name in an open set\'s header, and comes back to the jam', function (): void {
    $sam = User::factory()->create();
    $priya = User::factory()->create();
    $priya->person->update(['name' => 'Priya Shah']);
    $jam = Jam::factory()->create(['name' => 'Friday jam', 'starts_on' => today()->addDays(4)]);
    $set = Set::factory()->for($jam)->create(['name' => 'Soul corner', 'owner_person_id' => $priya->person->id]);
    Slot::factory()->for(SetSong::factory()->for($set))->forPart('bass')->create(['person_id' => $sam->person->id]);
    $this->actingAs($sam);

    visit("/jams/{$jam->id}")
        ->on()->mobile()
        ->assertPresent("a[href=\"/people/{$priya->person->id}\"]")
        ->click("a[href=\"/people/{$priya->person->id}\"]")
        ->assertPresent("h1:text-is('Priya Shah')")
        ->click('button:has-text("Friday jam")')
        ->assertPathIs("/jams/{$jam->id}")
        ->assertNoJavaScriptErrors();
});

it('lays a card out in two columns on a laptop, the person on the left and their sets on the right, and stacks them on a phone (agreed 2026-12-30)', function (): void {
    $this->actingAs(User::factory()->create());
    $priya = User::factory()->create()->person;
    $priya->update(['name' => 'Priya Shah']);
    $where = <<<'JS'
        (() => {
            const card = document.querySelector('h1').closest('.paper').getBoundingClientRect();
            const heading = [...document.querySelectorAll('h2')].find((h) => h.textContent.includes('Coming up')).getBoundingClientRect();
            return { beside: heading.left > card.right, under: heading.top > card.bottom };
        })()
        JS;

    $laptop = visit("/people/{$priya->id}")->resize(1440, 900)->assertSee('Coming up');
    expect($laptop->script($where))->toBe(['beside' => true, 'under' => false]);

    $phone = visit("/people/{$priya->id}")->on()->mobile()->assertSee('Coming up');
    expect($phone->script($where))->toBe(['beside' => false, 'under' => true]);
    $phone->assertNoJavaScriptErrors();
});

it('lists people two across on a laptop and one under another on a phone (agreed 2026-12-30, board R)', function (): void {
    $this->actingAs(User::factory()->create());
    foreach (['Ana Ruiz', 'Ben Ode', 'Cara Tan'] as $name) {
        User::factory()->create()->person->update(['name' => $name]);
    }
    $where = <<<'JS'
        (() => {
            const [first, second] = [...document.querySelectorAll('ul[aria-label="People"] > li')].map((row) => row.getBoundingClientRect());
            return Math.abs(first.top - second.top) < 2 && second.left > first.right;
        })()
        JS;

    $laptop = visit('/you/people')->resize(1440, 900)->assertSee('Cara Tan');
    expect($laptop->script($where))->toBeTrue();

    $phone = visit('/you/people')->on()->mobile()->assertSee('Cara Tan');
    expect($phone->script($where))->toBeFalse();
    $phone->assertNoJavaScriptErrors();
});
