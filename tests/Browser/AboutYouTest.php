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
        ->assertSee('What you play not said yet')
        ->click('a[href="/you/about"]')
        ->assertPresent("h1:text-is('About you')")
        ->assertSee('Until then, your initials')
        ->type('bio', 'Bass most weeks. In a covers band.')
        ->click("h1:text-is('About you')")
        ->assertSee('✓ Saved')
        ->click('[role="switch"]')
        ->assertSee('Your name still shows on sheets and sets')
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
