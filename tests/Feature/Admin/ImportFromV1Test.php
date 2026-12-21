<?php

use App\Enums\SongReviewDecision;
use App\Filament\Pages\ImportFromV1;
use App\Import\LegacyUpload;
use App\Models\Person;
use App\Models\Song;
use App\Models\User;
use Filament\Actions\Testing\TestAction;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Livewire\Livewire;
use Tests\Support\LegacyDatabase;

beforeEach(function (): void {
    Storage::fake(LegacyUpload::diskName());
    $this->actingAs(User::factory()->admin()->create());
});

function v1DatabaseFile(): string
{
    return LegacyDatabase::sampleFile();
}

function uploadedV1(string $bytes, string $name = 'database.sqlite'): string
{
    $path = LegacyUpload::DIRECTORY.'/'.$name;
    Storage::disk(LegacyUpload::diskName())->put($path, $bytes);

    return $path;
}

it('checks an upload without writing anything, then imports it and deletes the file', function (): void {
    uploadedV1(v1DatabaseFile());

    $page = Livewire::test(ImportFromV1::class)
        ->callAction('check')
        ->assertNotified('Checked: nothing was written')
        ->assertSee('users: 1 read · 1 would come across');

    expect(Person::query()->where('name', 'Priya Shah')->exists())->toBeFalse()
        ->and(Storage::disk(LegacyUpload::diskName())->files(LegacyUpload::DIRECTORY))->toHaveCount(1);

    $page->callAction('import')->assertNotified('Imported, and the upload is deleted');

    expect(Person::query()->where('name', 'Priya Shah')->exists())->toBeTrue()
        ->and(Storage::disk(LegacyUpload::diskName())->files(LegacyUpload::DIRECTORY))->toBeEmpty();
});

it('shows the last import when the page is opened again', function (): void {
    uploadedV1(v1DatabaseFile());
    Livewire::test(ImportFromV1::class)->callAction('import');

    Livewire::test(ImportFromV1::class)
        ->assertSee('Import · ')
        ->assertSee('users: 1 read · 1 imported')
        ->assertSee('Nothing uploaded');
});

it('takes an upload through the form, gzipped backups included, and keeps only the newest', function (): void {
    uploadedV1('an older upload', 'older.sqlite');

    Livewire::test(ImportFromV1::class)
        ->callAction('uploadDatabase', data: ['database' => UploadedFile::fake()->createWithContent('database.sqlite.181226.bak.gz', (string) gzencode(v1DatabaseFile()))])
        ->assertHasNoActionErrors()
        ->assertNotified('Checked: nothing was written')
        ->assertSee('Superstiton');

    $files = Storage::disk(LegacyUpload::diskName())->files(LegacyUpload::DIRECTORY);
    expect($files)->toHaveCount(1)->and($files[0])->not->toBe(LegacyUpload::DIRECTORY.'/older.sqlite');
});

it("turns away a file that isn't v1's database, and deletes it", function (string $bytes): void {
    uploadedV1($bytes);

    Livewire::test(ImportFromV1::class)
        ->callAction('check')
        ->assertNotified("Couldn't use that file");

    expect(Storage::disk(LegacyUpload::diskName())->files(LegacyUpload::DIRECTORY))->toBeEmpty()
        ->and(app(LegacyUpload::class)->pending())->toBeNull();
})->with([
    'not SQLite' => ['hello'],
    'another SQLite database' => [(function (): string {
        $path = tempnam(sys_get_temp_dir(), 'other-');
        (new PDO('sqlite:'.$path))->exec('create table notes (id integer)');
        $bytes = (string) file_get_contents($path);
        unlink($path);

        return $bytes;
    })()],
]);

it('saves songbook review decisions for the next check, and drops the row', function (): void {
    uploadedV1(v1DatabaseFile());

    Livewire::test(ImportFromV1::class)
        ->callAction('check')
        ->assertSee('Superstiton')
        ->callAction(TestAction::make('same')->table(md5('superstiton|stevie wonder')))
        ->assertSee('Same song as Superstition')
        ->callAction('import');

    expect(DB::table('legacy_song_decisions')->sole())
        ->decision->toBe(SongReviewDecision::Merge->value)
        ->title->toBe('Superstition')
        ->and(Song::query()->where('title', 'like', 'Superstit%')->count())->toBe(1);
});

it('deletes uploads left for more than an hour', function (): void {
    $path = uploadedV1(v1DatabaseFile());
    $this->travel(LegacyUpload::KEEP_MINUTES + 1)->minutes();

    Livewire::test(ImportFromV1::class)->assertSee('Nothing uploaded');

    expect(Storage::disk(LegacyUpload::diskName())->exists($path))->toBeFalse();
});

it('is for admins only', function (): void {
    $this->actingAs(User::factory()->create());

    $this->get(ImportFromV1::getUrl())->assertForbidden();
});
