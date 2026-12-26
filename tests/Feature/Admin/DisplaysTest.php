<?php

use App\Actions\Displays\DisplayLogo;
use App\Filament\Resources\Displays\Pages\ManageDisplays;
use App\Models\Display;
use App\Models\Jam;
use App\Models\User;
use App\Models\Venue;
use Filament\Actions\Testing\TestAction;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Livewire\Livewire;

beforeEach(function (): void {
    Storage::fake(config('filesystems.photos_disk'));
    $this->actingAs(User::factory()->admin()->create());
});

it('adds a display for venues, and only one can be for any jam without its own', function (): void {
    $crown = Venue::factory()->create(['name' => 'The Crown']);
    $bar = Display::factory()->forAnyJam()->create(['name' => 'Bar TV']);

    Livewire::test(ManageDisplays::class)
        ->callAction('create', data: ['name' => 'Stage laptop', 'is_default' => true, 'venue_ids' => [$crown->id]])
        ->assertHasNoFormErrors();

    $laptop = Display::query()->where('name', 'Stage laptop')->firstOrFail();

    expect($laptop->is_default)->toBeTrue()
        ->and(strlen($laptop->code))->toBe(32)
        ->and($bar->fresh()->is_default)->toBeFalse()
        ->and($crown->fresh()->display_id)->toBe($laptop->id);
});

it('moves a venue from one display to another, and lets go of venues taken off', function (): void {
    $crown = Venue::factory()->create();
    $anchor = Venue::factory()->create();
    $laptop = Display::factory()->create();
    $bar = Display::factory()->create();
    $crown->forceFill(['display_id' => $bar->id])->save();
    $anchor->forceFill(['display_id' => $laptop->id])->save();

    Livewire::test(ManageDisplays::class)
        ->callAction(TestAction::make('edit')->table($laptop), data: ['name' => 'Stage laptop', 'is_default' => false, 'venue_ids' => [$crown->id]]);

    expect($crown->fresh()->display_id)->toBe($laptop->id)
        ->and($anchor->fresh()->display_id)->toBeNull()
        ->and($laptop->fresh()->name)->toBe('Stage laptop');
});

it('resets an address, and deleting a display leaves its jams without one', function (): void {
    $display = Display::factory()->create();
    $jam = Jam::factory()->create(['display_id' => $display->id]);
    $oldCode = $display->code;

    Livewire::test(ManageDisplays::class)
        ->callAction(TestAction::make('resetAddress')->table($display))
        ->assertNotified();

    expect($display->fresh()->code)->not->toBe($oldCode);

    Livewire::test(ManageDisplays::class)->callAction(TestAction::make('delete')->table($display));

    expect(Display::query()->find($display->id))->toBeNull()
        ->and($jam->fresh()->display_id)->toBeNull();
});

it('says what each display shows now: the jam on today, or the logo', function (): void {
    $display = Display::factory()->create(['name' => 'Stage laptop']);
    $idle = Display::factory()->create(['name' => 'Bar TV']);
    Jam::factory()->create(['display_id' => $display->id, 'name' => 'Friday jam', 'starts_on' => today()]);
    Jam::factory()->create(['display_id' => $idle->id, 'starts_on' => today()->addWeek()]);

    Livewire::test(ManageDisplays::class)
        ->assertTableColumnStateSet('now_showing', 'Friday jam', $display)
        ->assertTableColumnStateSet('now_showing', 'Logo', $idle);
});

it('keeps one logo for every display, served to screens that never sign in', function (): void {
    Livewire::test(ManageDisplays::class)
        ->callAction('logo', data: ['logo' => UploadedFile::fake()->image('band.png', 400, 400)])
        ->assertNotified();

    $this->app['auth']->forgetGuards();
    $url = app(DisplayLogo::class)->url();

    expect($url)->not->toBeNull();
    $this->get($url)
        ->assertOk()
        ->assertHeader('Content-Type', 'image/png')
        ->assertHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
});

it('replaces the logo, and removes it', function (): void {
    $page = Livewire::test(ManageDisplays::class)
        ->callAction('logo', data: ['logo' => UploadedFile::fake()->image('one.png')])
        ->callAction('logo', data: ['logo' => UploadedFile::fake()->image('two.webp')]);

    expect(Storage::disk(config('filesystems.photos_disk'))->files('branding'))->toHaveCount(1)
        ->and(app(DisplayLogo::class)->path())->toEndWith('.webp');

    $page->callAction('removeLogo');

    expect(app(DisplayLogo::class)->path())->toBeNull();
    $this->get(route('api.v1.display-logo'))->assertNotFound();
});

it('keeps displays to admins', function (): void {
    $this->actingAs(User::factory()->create());

    $this->getJson(route('api.v1.displays.index'))->assertForbidden();
    $this->get('/admin/displays')->assertForbidden();
});
