<?php

use App\Actions\Songbook\LookUpSongDetails;
use App\Actions\Songbook\MergeSongs;
use App\Actions\Songbook\UpdateSong;
use App\Filament\Resources\Songs\Pages\ManageSongs;
use App\Models\Genre;
use App\Models\Song;
use App\Models\User;
use App\Support\Songbook\Deezer;
use Filament\Actions\Testing\TestAction;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Schedule;
use Illuminate\Support\Sleep;
use Livewire\Livewire;

/** A Deezer search result on a given album. */
function deezerHit(int $id, string $title, string $artist, int $albumId, int $rank = 500000, string $album = 'Talking Book', string $version = ''): array
{
    return ['id' => $id, 'title' => $title, 'title_version' => $version, 'rank' => $rank, 'artist' => ['name' => $artist], 'album' => ['id' => $albumId, 'title' => $album]];
}

/** A Deezer album as its album call returns it. */
function deezerAlbum(string $releaseDate, array $genres, string $type = 'album'): array
{
    return ['release_date' => $releaseDate, 'record_type' => $type, 'genres' => ['data' => array_map(fn (string $name): array => ['name' => $name], $genres)]];
}

/** Superstition on Deezer: the 1972 album, a 2005 best-of, a live take and someone else's cover. */
function fakeSuperstition(): void
{
    Http::fake([
        'api.deezer.com/search?*' => Http::response(['data' => [
            deezerHit(1, 'Superstition', 'Stevie Wonder', 10, 900000, 'The Definitive Collection'),
            deezerHit(2, 'Superstition', 'Stevie Wonder', 20, 800000),
            deezerHit(3, 'Superstition', 'Stevie Wonder', 30, 700000, 'Live at Last', 'Live'),
            deezerHit(4, 'Superstition', 'Stevie Ray Vaughan', 40, 600000, 'Live Alive'),
        ]]),
        'api.deezer.com/album/10' => Http::response(deezerAlbum('2005-03-01', ['Soul & Funk', 'Pop'], 'compile')),
        'api.deezer.com/album/20' => Http::response(deezerAlbum('1972-10-28', ['Soul & Funk'])),
    ]);
}

it('takes the earliest year of the original albums, not a best-of, and their genres most seen first', function (): void {
    fakeSuperstition();

    expect(app(Deezer::class)->details('Superstition', 'Stevie Wonder'))->toBe(['year' => 1972, 'genres' => ['Soul & Funk', 'Pop']]);
    Http::assertNotSent(fn ($request): bool => str_contains($request->url(), 'album/30') || str_contains($request->url(), 'album/40'));
});

it('fills in a song’s year and genres, and marks it checked', function (): void {
    fakeSuperstition();
    $song = Song::factory()->create(['title' => 'Superstition', 'artist' => 'Stevie Wonder']);

    expect(app(LookUpSongDetails::class)->handle($song))->toBeTrue();

    $song->refresh();
    expect($song->year)->toBe(1972)
        ->and($song->genres->pluck('name')->all())->toBe(['Soul & Funk', 'Pop'])
        ->and($song->details_checked_at)->not->toBeNull()
        ->and(Genre::query()->count())->toBe(2);
});

it('marks a song Deezer doesn’t know as checked, so it isn’t asked about again', function (): void {
    Http::fake(['api.deezer.com/*' => Http::response(['data' => []])]);
    $song = Song::factory()->create(['title' => 'Our Own Tune', 'artist' => 'The House Band']);

    app(LookUpSongDetails::class)->handle($song);

    expect($song->refresh()->details_checked_at)->not->toBeNull()->and($song->year)->toBeNull();
});

it('leaves a song unchecked when Deezer can’t be reached or is over its limit, and stops that run', function (): void {
    Http::fake([
        'api.deezer.com/search?*' => Http::response(['data' => [deezerHit(1, 'Superstition', 'Stevie Wonder', 20)]]),
        'api.deezer.com/album/*' => Http::response(['error' => ['type' => 'Exception', 'message' => 'Quota limit exceeded', 'code' => 4]]),
    ]);
    [$first, $second] = [Song::factory()->create(['title' => 'Superstition', 'artist' => 'Stevie Wonder']), Song::factory()->create()];

    expect(app(LookUpSongDetails::class)->next())->toBe(0)
        ->and($first->refresh()->details_checked_at)->toBeNull()
        ->and($second->refresh()->details_checked_at)->toBeNull();

    Http::fake(fn () => throw new ConnectionException('down'));
    expect(app(LookUpSongDetails::class)->handle($first))->toBeFalse();
});

it('checks songs not yet checked, half a second apart, never one an admin has set', function (): void {
    Sleep::fake();
    fakeSuperstition();
    $song = Song::factory()->create(['title' => 'Superstition', 'artist' => 'Stevie Wonder']);
    $done = Song::factory()->create(['details_checked_at' => now()->subDay()]);
    $admins = Song::factory()->create(['title' => 'Superstition', 'artist' => 'Stevie Wonder', 'details_set_by_admin' => true, 'year' => 1973]);

    $this->artisan('songs:look-up-details')->expectsOutput('1 songs checked')->assertSuccessful();

    expect($song->refresh()->year)->toBe(1972)
        ->and($admins->refresh()->year)->toBe(1973)
        ->and($done->refresh()->year)->toBeNull();
    Sleep::assertNeverSlept();

    Song::factory()->count(2)->create();
    $this->artisan('songs:look-up-details')->expectsOutput('2 songs checked');
    Sleep::assertSleptTimes(1);
});

it('looks songs up once a day, so the app can scale to zero', function (): void {
    $event = collect(Schedule::events())->first(fn ($event): bool => str_contains((string) $event->command, 'songs:look-up-details'));

    expect($event->expression)->toBe('17 4 * * *');
});

it('checks a song again once its title or artist is fixed', function (): void {
    $song = Song::factory()->create(['title' => 'Superstitio', 'artist' => 'Stevie Wonder', 'details_checked_at' => now()]);

    $song->update(['title' => 'Superstition']);

    expect($song->refresh()->details_checked_at)->toBeNull();
});

it('keeps an admin’s year and genres, and leaves a song to Deezer when they’re saved unchanged', function (): void {
    $admin = User::factory()->admin()->create();
    $song = Song::factory()->create(['year' => 2005]);
    LookUpSongDetails::setGenres($song, ['Pop']);

    app(UpdateSong::class)->details($admin, $song, 2005, ['Pop']);
    expect($song->refresh()->details_set_by_admin)->toBeFalse();

    app(UpdateSong::class)->details($admin, $song, 1972, ['Soul & Funk', 'Pop']);
    expect($song->refresh()->details_set_by_admin)->toBeTrue()
        ->and($song->year)->toBe(1972)
        ->and($song->genres->pluck('name')->all())->toBe(['Soul & Funk', 'Pop']);
});

it('keeps a merged song’s year and genres when the kept one has none', function (): void {
    $kept = Song::factory()->create();
    $merged = Song::factory()->create(['year' => 1972]);
    LookUpSongDetails::setGenres($merged, ['Soul & Funk']);

    app(MergeSongs::class)->handle($kept, collect([$merged]));

    expect($kept->refresh()->year)->toBe(1972)->and($kept->genres->pluck('name')->all())->toBe(['Soul & Funk']);
});

it('says a song’s year and genres on its page', function (): void {
    $this->actingAs(User::factory()->create());
    $song = Song::factory()->create(['year' => 1972]);
    LookUpSongDetails::setGenres($song, ['Soul & Funk', 'Pop']);

    $this->getJson("/api/v1/songs/{$song->id}")->assertOk()->assertJsonPath('data.year', 1972)->assertJsonPath('data.genres', ['Soul & Funk', 'Pop']);
});

it('looks a song up again from the back office, replacing a year and genres set by hand (user decision 2026-12-31)', function (): void {
    fakeSuperstition();
    $this->actingAs(User::factory()->admin()->create());
    $song = Song::factory()->create(['title' => 'Superstition', 'artist' => 'Stevie Wonder', 'year' => 1999, 'details_set_by_admin' => true, 'details_checked_at' => now()->subYear()]);
    LookUpSongDetails::setGenres($song, ['Rock']);

    Livewire::test(ManageSongs::class)
        ->callAction(TestAction::make('lookUpDetails')->table($song))
        ->assertNotified('“Superstition”: Soul & Funk, Pop · 1972');

    expect($song->refresh()->year)->toBe(1972)
        ->and($song->genres->pluck('name')->all())->toBe(['Soul & Funk', 'Pop'])
        ->and($song->details_set_by_admin)->toBeFalse()
        ->and($song->details_checked_at->isToday())->toBeTrue();
});

it('says when Deezer doesn’t know a song or can’t be reached, and changes nothing', function (bool $isReached, string $said): void {
    $this->actingAs(User::factory()->admin()->create());
    $song = Song::factory()->create(['title' => 'Our own song', 'year' => 2020, 'details_set_by_admin' => true]);
    LookUpSongDetails::setGenres($song, ['Rock']);
    Http::fake($isReached ? ['api.deezer.com/*' => Http::response(['data' => []])] : fn () => throw new ConnectionException('down'));

    Livewire::test(ManageSongs::class)
        ->callAction(TestAction::make('lookUpDetails')->table($song))
        ->assertNotified($said);

    expect($song->refresh()->year)->toBe(2020)
        ->and($song->genres->pluck('name')->all())->toBe(['Rock'])
        ->and($song->details_set_by_admin)->toBeTrue();
})->with([
    'unknown' => [true, 'Deezer doesn’t know “Our own song”, so nothing changed'],
    'unreachable' => [false, 'Couldn’t reach Deezer. Try again in a minute.'],
]);

it('lets only someone who can edit songs look one up', function (): void {
    fakeSuperstition();

    app(LookUpSongDetails::class)->now(User::factory()->create(), Song::factory()->create());
})->throws(AuthorizationException::class);
