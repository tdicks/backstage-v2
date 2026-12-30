<?php

use App\Actions\Songbook\LookUpSongDetails;
use App\Models\Capability;
use App\Models\Jam;
use App\Models\Part;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\Song;
use App\Models\User;
use App\Support\Suggestions\PartSuggestions;
use App\Support\Suggestions\PlayerProfile;
use Illuminate\Database\Eloquent\Collection;

/** A song someone played, on a part, at a played set some weeks ago, with others on it. */
function playedOn(Person $person, Song $song, string $part, array $with = [], ?Set $set = null, int $weeksAgo = 2): Set
{
    $set ??= Set::factory()->for(Jam::factory()->finished()->create())->create();
    $setSong = SetSong::factory()->for($set)->for($song)->create(['played_at' => now()->subWeeks($weeksAgo), 'position' => $set->setSongs()->count() + 1]);
    Slot::factory()->for($setSong)->forPart($part)->takenBy($person)->create();

    foreach ($with as $index => $other) {
        Slot::factory()->for($setSong)->forPart(['drums', 'vocals', 'keys'][$index % 3])->takenBy($other)->create();
    }

    return $set;
}

/** An open part on a song at an upcoming jam, loaded the way OpenParts loads it. */
function openPart(Song $song, string $part, array $people = []): Slot
{
    $set = Set::factory()->for(Jam::factory()->create())->create();
    $setSong = SetSong::factory()->for($set)->for($song)->create();

    foreach ($people as $index => $person) {
        Slot::factory()->for($setSong)->forPart(['drums', 'vocals', 'keys'][$index % 3])->takenBy($person)->create();
    }

    $slot = Slot::factory()->for($setSong)->forPart($part)->free()->create();

    return $slot->load(['part', 'setSong.song', 'setSong.set.owner', 'setSong.set.setSongs.slots.person']);
}

/** @return array{score: float, reason: string|null} */
function suggest(Person $person, Slot $slot): array
{
    return app(PartSuggestions::class)->score(new Collection([$slot]), PlayerProfile::for($person), $person->id)[$slot->id];
}

beforeEach(function (): void {
    $this->jo = User::factory()->create()->person;
});

it('says you know a song, and scores it highest', function (): void {
    $song = Song::factory()->create();
    Capability::factory()->for($this->jo)->for($song)->forPart('bass')->create();

    expect(suggest($this->jo, openPart($song, 'bass')))->toBe(['score' => 5.0, 'reason' => 'You know this song'])
        ->and(suggest($this->jo, openPart($song, 'keys'))['reason'])->toBeNull();
});

it('says when you played a song on this part, or which part you played it on', function (): void {
    $this->travelTo(now()->setDate(2026, 12, 30));
    $song = Song::factory()->create();
    playedOn($this->jo, $song, 'bass', weeksAgo: 6);

    expect(suggest($this->jo, openPart($song, 'bass')))->toBe(['score' => 4.0, 'reason' => 'You played this song in November'])
        ->and(suggest($this->jo, openPart($song, 'keys')))->toBe(['score' => 2.0, 'reason' => 'You played this song on bass']);
});

it('says you’ve played the artist, a genre or a decade you play a lot of, or that it’s a standard', function (): void {
    foreach (['Superstition', 'Higher Ground', 'Sir Duke'] as $title) {
        $song = Song::factory()->create(['title' => $title, 'artist' => 'Stevie Wonder', 'year' => 1973]);
        LookUpSongDetails::setGenres($song, ['Soul & Funk']);
        playedOn($this->jo, $song, 'bass');
    }
    $stevie = Song::factory()->create(['artist' => 'Stevie Wonder']);
    $funk = Song::factory()->create(['artist' => 'Chic']);
    LookUpSongDetails::setGenres($funk, ['Soul & Funk']);
    $seventies = Song::factory()->create(['artist' => 'Queen', 'year' => 1975]);
    $standard = Song::factory()->standard()->create();

    expect(suggest($this->jo, openPart($stevie, 'bass')))->toBe(['score' => 2.0, 'reason' => 'You’ve played Stevie Wonder before'])
        ->and(suggest($this->jo, openPart($funk, 'bass')))->toBe(['score' => 1.0, 'reason' => 'You play a lot of Soul & Funk'])
        ->and(suggest($this->jo, openPart($seventies, 'bass')))->toBe(['score' => 1.0, 'reason' => 'You play a lot of 70s songs'])
        ->and(suggest($this->jo, openPart($standard, 'bass')))->toBe(['score' => 1.0, 'reason' => 'A standard']);
});

it('lifts sets with people you’ve played with, half a point each up to one, never as the reason', function (): void {
    [$sam, $priya, $kim] = Person::factory()->count(3)->create()->all();
    playedOn($this->jo, Song::factory()->create(), 'bass', [$sam, $priya, $kim]);

    expect(suggest($this->jo, openPart(Song::factory()->create(), 'bass', [$sam])))->toBe(['score' => 0.5, 'reason' => null])
        ->and(suggest($this->jo, openPart(Song::factory()->create(), 'bass', [$sam, $priya, $kim]))['score'])->toBe(1.0);
});

it('leaves out your regulars, who are in most of your recent sets', function (): void {
    [$sam, $priya] = Person::factory()->count(2)->create()->all();
    playedOn($this->jo, Song::factory()->create(), 'bass', [$sam, $priya]);
    playedOn($this->jo, Song::factory()->create(), 'bass', [$sam]);
    playedOn($this->jo, Song::factory()->create(), 'bass', [$sam]);

    expect(suggest($this->jo, openPart(Song::factory()->create(), 'bass', [$sam]))['score'])->toBe(0.0)
        ->and(suggest($this->jo, openPart(Song::factory()->create(), 'bass', [$priya]))['score'])->toBe(0.5);
});

it('says nothing about someone who hasn’t played anything yet', function (): void {
    expect(suggest($this->jo, openPart(Song::factory()->create(), 'bass')))->toBe(['score' => 0.0, 'reason' => null]);
});
