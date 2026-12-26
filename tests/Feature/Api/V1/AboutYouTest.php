<?php

use App\Actions\People\PeoplePhotos;
use App\Actions\People\RemoveMember;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

beforeEach(function (): void {
    Storage::fake(config('filesystems.photos_disk'));
});

it('saves a short bio, trims it, and an empty one clears it', function (): void {
    $sam = User::factory()->create();

    $this->actingAs($sam)->patchJson(route('api.v1.me.about.update'), ['bio' => '  Bass most weeks.  '])
        ->assertOk()
        ->assertJsonPath('data.bio', 'Bass most weeks.');
    $this->actingAs($sam)->patchJson(route('api.v1.me.about.update'), ['bio' => str_repeat('a', 301)])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['bio' => 'Keep it to 300 characters.']);
    $this->actingAs($sam)->patchJson(route('api.v1.me.about.update'), ['bio' => ''])
        ->assertJsonPath('data.bio', null);
});

it('lets you leave People, and leaves your bio alone when only that changes', function (): void {
    $sam = User::factory()->create();
    $sam->person->forceFill(['bio' => 'Drums.'])->save();

    $this->actingAs($sam)->getJson(route('api.v1.me'))->assertJsonPath('data.show_in_people', true);
    $this->actingAs($sam)->patchJson(route('api.v1.me.about.update'), ['show_in_people' => false])
        ->assertJsonPath('data.show_in_people', false)
        ->assertJsonPath('data.bio', 'Drums.');
});

it('cuts a photo to a 512px WebP square, and shows it only to members', function (): void {
    $sam = User::factory()->create();

    $url = $this->actingAs($sam)->post(route('api.v1.me.photo.store'), ['photo' => UploadedFile::fake()->image('me.jpg', 1200, 800)], ['Accept' => 'application/json'])
        ->assertOk()
        ->json('data.photo_url');

    expect($url)->toStartWith("/api/v1/people/{$sam->person->id}/photo?v=");
    $path = $sam->person->fresh()->photo_path;
    [$width, $height, $type] = getimagesizefromstring(Storage::disk(config('filesystems.photos_disk'))->get($path));
    expect([$width, $height, $type])->toBe([PeoplePhotos::SIZE, PeoplePhotos::SIZE, IMAGETYPE_WEBP]);

    $this->actingAs(User::factory()->create())->get($url)->assertOk()->assertHeader('Content-Type', 'image/webp');
});

it('keeps photos from anyone not signed in', function (): void {
    $sam = User::factory()->create();
    $sam->person->forceFill(['photo_path' => "photos/{$sam->person->id}/one.webp"])->save();

    $this->getJson($sam->person->photoUrl())->assertUnauthorized();
});

it('turns down files that are not photos', function (): void {
    $sam = User::factory()->create();

    $this->actingAs($sam)->postJson(route('api.v1.me.photo.store'), ['photo' => UploadedFile::fake()->create('notes.pdf', 20, 'application/pdf')])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['photo' => 'That needs to be a photo (JPEG, PNG or WebP).']);
    $this->actingAs($sam)->postJson(route('api.v1.me.photo.store'), ['photo' => UploadedFile::fake()->create('broken.jpg', 5, 'image/jpeg')])
        ->assertUnprocessable();
});

it('removes your photo with Undo, and a new one replaces the old file', function (): void {
    $sam = User::factory()->create();
    $disk = Storage::disk(config('filesystems.photos_disk'));

    $this->actingAs($sam)->postJson(route('api.v1.me.photo.store'), ['photo' => UploadedFile::fake()->image('one.png', 600, 600)]);
    $first = $sam->person->fresh()->photo_path;

    $this->actingAs($sam)->deleteJson(route('api.v1.me.photo.destroy'))->assertJsonPath('data.photo_url', null);
    $this->actingAs($sam)->postJson(route('api.v1.me.photo.restore'))->assertOk();
    expect($sam->person->fresh()->photo_path)->toBe($first);

    $this->actingAs($sam)->postJson(route('api.v1.me.photo.store'), ['photo' => UploadedFile::fake()->image('two.png', 600, 600)]);
    $disk->assertMissing($first);
    expect($disk->files("photos/{$sam->person->id}"))->toHaveCount(1);
});

it('drops the photo and bio when someone leaves Backstage', function (): void {
    $sam = User::factory()->create();
    $this->actingAs($sam)->postJson(route('api.v1.me.photo.store'), ['photo' => UploadedFile::fake()->image('me.png', 600, 600)]);
    $sam->person->forceFill(['bio' => 'Keys.'])->save();

    app(RemoveMember::class)->handle($sam->fresh());

    $person = $sam->person->fresh();
    expect($person->bio)->toBeNull()->and($person->photo_path)->toBeNull();
    Storage::disk(config('filesystems.photos_disk'))->assertDirectoryEmpty("photos/{$person->id}");
});
