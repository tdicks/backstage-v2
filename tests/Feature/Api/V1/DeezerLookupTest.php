<?php

use App\Models\Song;
use App\Models\User;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;

/** A Deezer track as its search returns it. */
function deezerTrack(int $id, string $title, string $artist, string $album = 'Studio album', int $rank = 500000, string $version = '', int $duration = 240): array
{
    return [
        'id' => $id,
        'title' => $title,
        'title_short' => $title,
        'title_version' => $version,
        'duration' => $duration,
        'rank' => $rank,
        'artist' => ['id' => $id * 10, 'name' => $artist],
        'album' => ['id' => $id * 100, 'title' => $album, 'type' => 'album'],
        'type' => 'track',
    ];
}

describe('songs from Deezer', function (): void {
    it('finds original recordings, one of each song, most played first', function (): void {
        Http::fake(['api.deezer.com/search?*' => Http::response(['data' => [
            deezerTrack(1, 'Symphony of Destruction (Live)', 'Megadeth', 'Rust in Peace Live', 900000, '(Live)'),
            deezerTrack(2, 'Symphony of Destruction (Remastered 2004)', 'Megadeth', 'Countdown to Extinction', 800000, '(Remastered 2004)', 242),
            deezerTrack(3, 'Symphony of Destruction', 'Megadeth', 'Greatest Hits', 300000),
            deezerTrack(4, 'Symphony of Destruction', 'Metal Karaoke Band', 'Karaoke Hits', 950000),
            deezerTrack(5, 'Symphony of Destruction', 'The Shredders', 'A Tribute to Megadeth', 940000),
            deezerTrack(6, 'Sweating Bullets', 'Megadeth', 'Countdown to Extinction', 600000),
        ]])]);

        $this->actingAs(User::factory()->create())->getJson(route('api.v1.songs.deezer', ['search' => 'Megadeth - Symphony']))
            ->assertOk()
            ->assertJsonPath('meta.reachable', true)
            ->assertJsonPath('data', [
                ['deezer_id' => '2', 'title' => 'Symphony of Destruction', 'artist' => 'Megadeth', 'album' => 'Countdown to Extinction', 'duration_seconds' => 242],
                ['deezer_id' => '6', 'title' => 'Sweating Bullets', 'artist' => 'Megadeth', 'album' => 'Countdown to Extinction', 'duration_seconds' => 240],
            ]);

        Http::assertSent(fn ($request): bool => $request['q'] === 'Megadeth Symphony');
    });

    it('keeps titles that only sound like versions', function (): void {
        Http::fake(['api.deezer.com/*' => Http::response(['data' => [
            deezerTrack(1, 'Live and Let Die', 'Wings'),
            deezerTrack(2, 'Cover Me', 'Bruce Springsteen'),
            deezerTrack(3, 'Lightning Crashes', 'Live'),
        ]])]);

        $this->actingAs(User::factory()->create())->getJson(route('api.v1.songs.deezer', ['search' => 'live']))
            ->assertJsonPath('data.*.title', ['Live and Let Die', 'Cover Me', 'Lightning Crashes']);
    });

    it('leaves out songs already in the songbook', function (): void {
        Song::factory()->create(['title' => 'Enter Sandman', 'artist' => 'Metallica']);
        Http::fake(['api.deezer.com/*' => Http::response(['data' => [
            deezerTrack(1, 'Enter Sandman (Remastered)', 'Metallica', rank: 900000),
            deezerTrack(2, 'Sad but True', 'Metallica'),
        ]])]);

        $this->actingAs(User::factory()->create())->getJson(route('api.v1.songs.deezer', ['search' => 'metallica']))
            ->assertJsonPath('data.*.title', ['Sad but True']);
    });

    it('asks Deezer once for the same search a while', function (): void {
        Http::fake(['api.deezer.com/*' => Http::response(['data' => [deezerTrack(1, 'Raining Blood', 'Slayer')]])]);
        $user = User::factory()->create();

        $this->actingAs($user)->getJson(route('api.v1.songs.deezer', ['search' => 'Raining Blood']))->assertJsonPath('data.0.title', 'Raining Blood');
        $this->actingAs($user)->getJson(route('api.v1.songs.deezer', ['search' => 'raining blood']))->assertJsonPath('data.0.title', 'Raining Blood');

        Http::assertSentCount(1);
    });

    it("says when Deezer can't be reached", function (): void {
        Http::fake(['api.deezer.com/*' => fn () => throw new ConnectionException('down')]);

        $this->actingAs(User::factory()->create())->getJson(route('api.v1.songs.deezer', ['search' => 'Raining Blood']))
            ->assertOk()
            ->assertJsonPath('data', [])
            ->assertJsonPath('meta.reachable', false);
    });

    it('counts an error from Deezer as not reached', function (): void {
        Http::fake(['api.deezer.com/*' => Http::response(['error' => ['type' => 'Exception', 'message' => 'Quota limit exceeded', 'code' => 4]])]);

        $this->actingAs(User::factory()->create())->getJson(route('api.v1.songs.deezer', ['search' => 'Raining Blood']))
            ->assertJsonPath('meta.reachable', false);
    });

    it('is for people with an account', function (): void {
        $this->getJson(route('api.v1.songs.deezer', ['search' => 'Raining Blood']))->assertUnauthorized();
    });
});

describe('who a song is by', function (): void {
    it('suggests songbook artists first, then Deezer spellings', function (): void {
        Song::factory()->create(['artist' => 'Slade']);
        Song::factory()->create(['artist' => 'Slayer']);
        Http::fake(['api.deezer.com/search/artist*' => Http::response(['data' => [
            ['id' => 1, 'name' => 'Slayer'],
            ['id' => 2, 'name' => 'Slash'],
            ['id' => 3, 'name' => 'Slayer Tribute Band'],
        ]])]);

        $this->actingAs(User::factory()->create())->getJson(route('api.v1.artists.index', ['search' => 'Sla']))
            ->assertOk()
            ->assertJsonPath('meta.reachable', true)
            ->assertJsonPath('data', [
                ['name' => 'Slade', 'from' => 'songbook'],
                ['name' => 'Slayer', 'from' => 'songbook'],
                ['name' => 'Slash', 'from' => 'deezer'],
            ]);
    });

    it("still suggests songbook artists when Deezer can't be reached", function (): void {
        Song::factory()->create(['artist' => 'Motörhead']);
        Http::fake(['api.deezer.com/*' => Http::response('Bad gateway', 502)]);

        $this->actingAs(User::factory()->create())->getJson(route('api.v1.artists.index', ['search' => 'motor']))
            ->assertJsonPath('data', [['name' => 'Motörhead', 'from' => 'songbook']])
            ->assertJsonPath('meta.reachable', false);
    });
});

describe('adding a song found on Deezer', function (): void {
    it('keeps its Deezer id and length', function (): void {
        $this->actingAs(User::factory()->create())->postJson(route('api.v1.songs.store'), [
            'title' => 'Symphony of Destruction',
            'artist' => 'Megadeth',
            'deezer_id' => '2114406',
            'duration_seconds' => 242,
        ])->assertCreated()->assertJsonPath('data.parts', ['Vocals', 'Lead guitar', 'Bass', 'Drums']);

        expect(Song::query()->sole())
            ->source->toBe('deezer')
            ->source_id->toBe('2114406')
            ->duration_seconds->toBe(242);
    });

    it('gives a song already written in its Deezer details', function (): void {
        $song = Song::factory()->create(['title' => 'Raining Blood', 'artist' => 'Slayer', 'source' => null, 'source_id' => null, 'duration_seconds' => null]);

        $this->actingAs(User::factory()->create())->postJson(route('api.v1.songs.store'), [
            'title' => 'Raining blood',
            'artist' => 'slayer',
            'deezer_id' => '993',
            'duration_seconds' => 254,
        ])->assertOk()->assertJsonPath('data.id', $song->id);

        expect($song->refresh())->source_id->toBe('993')->duration_seconds->toBe(254);
    });
});
