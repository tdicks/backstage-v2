<?php

use App\Models\User;
use Illuminate\Support\Facades\Storage;

/*
 * The upload itself is covered by Feature/Api/V1/AboutYouTest and the SPA's AboutYou test: Pest's
 * browser server doesn't pass files through yet, so here the photo is already in place.
 */

it('writes a few words and leaves People from About you', function (): void {
    $user = User::factory()->create();
    $this->actingAs($user);

    visit('/you')
        ->on()->mobile()
        ->assertDontSee('not said yet')
        ->click('a[href="/you/about"]')
        ->assertPresent("h1:text-is('About you')")
        ->assertSee('Until then, your initials')
        ->type('bio', 'Bass most weeks. In a covers band.')
        ->click("h1:text-is('About you')")
        ->assertSee('✓ Saved')
        ->click('[role="switch"]')
        ->assertSee('Hidden')
        ->assertNoJavaScriptErrors();

    $person = $user->person->fresh();
    expect($person->bio)->toBe('Bass most weeks. In a covers band.')
        ->and($person->show_in_people)->toBeFalse();
});

it('shows your photo on You and About you, and removes it with Undo', function (): void {
    Storage::fake(config('filesystems.photos_disk'));
    $user = User::factory()->create();
    $image = imagecreatetruecolor(64, 64);
    ob_start();
    imagewebp($image);
    $path = "photos/{$user->person->id}/first.webp";
    Storage::disk(config('filesystems.photos_disk'))->put($path, (string) ob_get_clean());
    $user->person->forceFill(['photo_path' => $path, 'bio' => 'Keys.'])->save();
    $this->actingAs($user);

    visit('/you')
        ->on()->mobile()
        ->assertSee('photo · bio')
        ->assertPresent('img[src="/api/v1/people/'.$user->person->id.'/photo?v=first"]')
        ->click('a[href="/you/about"]')
        ->assertSee('Change photo')
        ->click('button:text-is("Remove photo")')
        ->assertSee('Photo removed')
        ->assertSee('Add a photo')
        ->click('button:text-is("Undo")')
        ->assertSee('Change photo')
        ->assertNoJavaScriptErrors();

    expect($user->person->fresh()->photo_path)->toBe($path);
});

it('puts You beside each of your pages on a laptop, with the open one marked, and keeps the list on a phone (agreed 2026-12-30)', function (): void {
    $this->actingAs(User::factory()->create(['name' => 'Alex Rivera']));

    $page = visit('/you')
        ->resize(1440, 900)
        ->assertSee('Your details')
        ->assertVisible('main input[value="Alex Rivera"]')
        ->click('main a[href="/you/about"]')
        ->assertPathIs('/you/about')
        ->assertPresent('main h1:text-is("About you")')
        ->assertAttribute('main a[href="/you/about"]', 'aria-current', 'page');

    $places = $page->script(<<<'JS'
        (() => {
            const list = document.querySelector('ul[aria-label="Your account"]').getBoundingClientRect();
            const title = document.querySelector('main h1').getBoundingClientRect();
            return { isBeside: list.right < title.left, listShare: Math.round((list.width / document.querySelector('main').getBoundingClientRect().width) * 100) };
        })()
        JS);

    expect($places['isBeside'])->toBeTrue()
        ->and($places['listShare'])->toBeGreaterThan(25)->toBeLessThan(36);

    visit('/you/about')
        ->on()->mobile()
        ->assertVisible('main h1:text-is("About you")')
        ->assertMissing('ul[aria-label="Your account"]')
        ->navigate('/you')
        ->assertVisible('ul[aria-label="Your account"]')
        ->assertMissing('main input[value="Alex Rivera"]')
        ->assertNoJavaScriptErrors();
});
