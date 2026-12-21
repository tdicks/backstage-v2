<?php

use App\Import\LegacyUpload;
use App\Models\Person;
use App\Models\User;
use Illuminate\Support\Facades\Storage;
use Tests\Support\LegacyDatabase;

it('checks an uploaded v1 backup, reviews a near match, imports it and deletes the file', function (): void {
    $this->actingAs(User::factory()->admin()->create());
    $disk = Storage::disk(LegacyUpload::diskName());
    $disk->deleteDirectory(LegacyUpload::DIRECTORY);
    $disk->put(LegacyUpload::DIRECTORY.'/database.sqlite.bak.gz', (string) gzencode(LegacyDatabase::sampleFile()));

    visit('/admin/import-from-v1')
        ->assertSee('Uploaded')
        ->click('Check again')
        ->assertSee('Checked: nothing was written')
        ->assertSee('users: 1 read · 1 would come across')
        ->assertSee('Superstiton')
        ->screenshot(filename: 'admin-import-from-v1')
        ->click('.fi-ta-row .fi-icon-btn')
        ->click('.fi-dropdown-panel button:has-text("Same song")')
        ->assertSee('Same song as Superstition')
        ->click('.fi-section button.fi-color-success')
        ->click('.fi-modal-footer-actions button.fi-color-success')
        ->assertSee('Imported, and the upload is deleted')
        ->assertNoJavaScriptErrors();

    expect(Person::query()->where('name', 'Priya Shah')->exists())->toBeTrue()
        ->and($disk->files(LegacyUpload::DIRECTORY))->toBeEmpty();
});

it('opens the upload form before anything has been checked, on a phone too', function (): void {
    $this->actingAs(User::factory()->admin()->create());
    Storage::disk(LegacyUpload::diskName())->deleteDirectory(LegacyUpload::DIRECTORY);

    visit('/admin/import-from-v1')
        ->on()->mobile()
        ->assertSee('Nothing uploaded')
        ->click('Upload and check')
        ->assertVisible('.fi-modal-window input[type="file"], .fi-modal-window .filepond--root')
        ->assertSee('.sqlite.gz backup')
        ->assertNoJavaScriptErrors();
});
