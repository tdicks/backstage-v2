<?php

use App\Enums\JamStatus;
use App\Models\Jam;
use App\Models\Part;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\Song;
use App\Models\User;

function partId(string $key): int
{
    return Part::query()->where('key', $key)->valueOrFail('id');
}

/** A set run by its owner, with one helper. */
function runSet(array $attributes = []): array
{
    $owner = User::factory()->create();
    $owner->person->update(['name' => 'Sam']);
    $helper = User::factory()->create();
    $set = Set::factory()->create(['owner_person_id' => $owner->person->id, 'name' => "Sam's set", ...$attributes]);
    $set->collaborators()->attach($helper->person->id);

    return [$set, $owner, $helper];
}

describe('starting a set', function (): void {
    it('starts a set at the end of the running order, named after you', function (): void {
        $user = User::factory()->create();
        $user->person->update(['name' => 'Sam']);
        $jam = Jam::factory()->create();
        Set::factory()->for($jam)->create(['position' => 3]);

        $this->actingAs($user)->postJson(route('api.v1.sets.store', $jam))
            ->assertCreated()
            ->assertJsonPath('data.name', "Sam's set")
            ->assertJsonPath('data.owner.kind', 'you')
            ->assertJsonPath('data.helpers', [])
            ->assertJsonPath('data.songs', [])
            ->assertJsonPath('data.abilities', ['manage' => true, 'rename' => true, 'manage_helpers' => true, 'hand_over' => true, 'leave' => false, 'tick_off' => false, 'ask_to_play' => true, 'reset_played' => false, 'put_on_jam' => false, 'take_off_jam' => true, 'feature' => false, 'aim' => false, 'look_for_performers' => false]);

        expect(Set::query()->latest('id')->first())->position->toBe(4)->jam_id->toBe($jam->id);
    });

    it("refuses members once the jam isn't taking names, but not admins", function (): void {
        $jam = Jam::factory()->notTakingNames()->create();

        $this->actingAs(User::factory()->create())->postJson(route('api.v1.sets.store', $jam))
            ->assertForbidden()
            ->assertJsonPath('message', 'Sign-ups are closed for this jam.');
        $this->actingAs(User::factory()->create())->getJson(route('api.v1.jams.show', $jam))
            ->assertJsonPath('data.abilities.start_set', false);

        $this->actingAs(User::factory()->admin()->create())->postJson(route('api.v1.sets.store', $jam))->assertCreated();
    });

    it('refuses members once the jam has finished, but not admins putting the record straight', function (): void {
        $jam = Jam::factory()->finished()->create();

        $this->actingAs(User::factory()->create())->postJson(route('api.v1.sets.store', $jam))
            ->assertForbidden()
            ->assertJsonPath('message', 'This jam has finished.');

        $this->actingAs(User::factory()->admin()->create())->postJson(route('api.v1.sets.store', $jam))->assertCreated();
    });
});

describe('the set itself', function (): void {
    it('lets only the owner rename it', function (): void {
        [$set, $owner, $helper] = runSet();

        $this->actingAs($helper)->patchJson(route('api.v1.sets.update', $set), ['version' => 1, 'name' => 'Heavy hour'])
            ->assertForbidden()
            ->assertJsonPath('message', 'Only the person who started this set can rename this set.');

        $this->actingAs($owner)->patchJson(route('api.v1.sets.update', $set), ['version' => 1, 'name' => 'Heavy hour'])
            ->assertOk()
            ->assertJsonPath('data.name', 'Heavy hour')
            ->assertJsonPath('data.version', 2);
    });

    it('lets a helper stop it taking names', function (): void {
        [$set, , $helper] = runSet();

        $this->actingAs($helper)->patchJson(route('api.v1.sets.update', $set), ['version' => 1, 'is_taking_names' => false])
            ->assertOk()
            ->assertJsonPath('data.is_taking_names', false)
            ->assertJsonPath('data.is_taking_names_on_set', false)
            ->assertJsonPath('data.abilities', ['manage' => true, 'rename' => false, 'manage_helpers' => false, 'hand_over' => false, 'leave' => true, 'tick_off' => false, 'ask_to_play' => true, 'reset_played' => false, 'put_on_jam' => false, 'take_off_jam' => true, 'feature' => false, 'aim' => false, 'look_for_performers' => false]);
    });

    it('answers 409 with the set as it is now when someone else changed it first', function (): void {
        [$set, $owner] = runSet();
        $set->update(['name' => 'Early doors']);

        $this->actingAs($owner)->patchJson(route('api.v1.sets.update', $set), ['version' => 1, 'name' => 'Heavy hour'])
            ->assertConflict()
            ->assertJsonPath('data.name', 'Early doors');
    });

    it('rubs the set out and brings it back with its songs and names', function (): void {
        [$set, , $helper] = runSet();
        $slot = Slot::factory()->for(SetSong::factory()->for($set))->forPart('bass')->takenBy(Person::factory()->account()->create())->create();

        $this->actingAs($helper)->deleteJson(route('api.v1.sets.destroy', $set))->assertNoContent();
        expect($set->fresh()->trashed())->toBeTrue();

        $this->actingAs($helper)->postJson(route('api.v1.sets.restore', $set))
            ->assertOk()
            ->assertJsonPath('data.songs.0.slots.0.person.id', $slot->person_id);
    });

    it("won't let someone outside the set change it", function (): void {
        [$set] = runSet();
        $stranger = User::factory()->create();

        $this->actingAs($stranger)->deleteJson(route('api.v1.sets.destroy', $set))
            ->assertForbidden()
            ->assertJsonPath('message', 'Only the people running this set can change this set.');
        $this->actingAs($stranger)->getJson(route('api.v1.jams.show', $set->jam_id))
            ->assertJsonPath('data.sets.0.abilities', ['manage' => false, 'rename' => false, 'manage_helpers' => false, 'hand_over' => false, 'leave' => false, 'tick_off' => false, 'ask_to_play' => false, 'reset_played' => false, 'put_on_jam' => false, 'take_off_jam' => false, 'feature' => false, 'aim' => false, 'look_for_performers' => false]);
    });
});

describe('helpers', function (): void {
    it('lets the owner add and remove helpers, who show on the set', function (): void {
        [$set, $owner] = runSet();
        $priya = Person::factory()->account()->create(['name' => 'Priya']);

        $this->actingAs($owner)->postJson(route('api.v1.sets.helpers.store', $set), ['person_id' => $priya->id])
            ->assertOk()
            ->assertJsonCount(2, 'data.helpers')
            ->assertJsonPath('data.helpers.1.name', 'Priya');

        $this->actingAs($owner)->deleteJson(route('api.v1.sets.helpers.destroy', [$set, $priya]))
            ->assertOk()
            ->assertJsonCount(1, 'data.helpers');
    });

    it("doesn't let a helper choose other helpers, but lets them leave", function (): void {
        [$set, , $helper] = runSet();

        $this->actingAs($helper)->postJson(route('api.v1.sets.helpers.store', $set), ['person_id' => Person::factory()->account()->create()->id])
            ->assertForbidden()
            ->assertJsonPath('message', 'Only the person who started this set can choose collaborators.');

        $this->actingAs($helper)->deleteJson(route('api.v1.sets.helpers.destroy', [$set, $helper->person]))
            ->assertOk()
            ->assertJsonPath('data.helpers', [])
            ->assertJsonPath('data.abilities.manage', false);
    });

    it('only takes people with an account', function (): void {
        [$set, $owner] = runSet();

        $this->actingAs($owner)->postJson(route('api.v1.sets.helpers.store', $set), ['person_id' => Person::factory()->guest()->create()->id])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['person_id' => 'Only people with an account can collaborate on a set.']);
    });

    it('lets a helper put their name down on a set that is not taking names', function (): void {
        [$set, , $helper] = runSet(['is_taking_names' => false]);
        $slot = Slot::factory()->for(SetSong::factory()->for($set))->forPart('bass')->free()->create();

        $this->actingAs($helper)->postJson(route('api.v1.slots.sign-up', $slot), ['version' => 1])->assertOk();
    });

    it('finds members by name, never guests', function (): void {
        Person::factory()->account()->create(['name' => 'Priya Shah']);
        Person::factory()->guest()->create(['name' => 'Priya the guest']);

        $this->actingAs(User::factory()->create(['name' => 'Sam']))->getJson(route('api.v1.people.index', ['search' => 'pri']))
            ->assertOk()
            ->assertJsonPath('data.*.name', ['Priya Shah']);
    });
});

describe('songs on a set', function (): void {
    it('writes a songbook song at the end with its usual parts free, and links to lyrics and tab', function (): void {
        [$set, $owner] = runSet();
        SetSong::factory()->for($set)->create(['position' => 1]);
        $valerie = Song::factory()->create(['title' => 'Valerie', 'artist' => 'Amy Winehouse']);
        $valerie->usualParts()->attach([partId('vocals') => ['position' => 1], partId('keys') => ['position' => 2]]);

        $this->actingAs($owner)->postJson(route('api.v1.set-songs.store', $set), ['song_id' => $valerie->id])
            ->assertOk()
            ->assertJsonPath('data.songs.1.title', 'Valerie')
            ->assertJsonPath('data.songs.1.slots.*.part.name', ['Vocals', 'Keys'])
            ->assertJsonPath('data.songs.1.slots.*.person', [null, null])
            ->assertJsonPath('data.songs.1.lyrics_url', 'https://genius.com/search?q=Valerie%20Amy%20Winehouse')
            ->assertJsonPath('data.songs.1.tab_url', 'https://www.songsterr.com/?pattern=Valerie%20Amy%20Winehouse')
            ->assertJsonPath('data.songs.1.play_url', 'https://open.spotify.com/search/Valerie%20Amy%20Winehouse');
    });

    it('gives a song with no usual parts vocals, guitar, bass and drums', function (): void {
        [$set, $owner] = runSet();

        $this->actingAs($owner)->postJson(route('api.v1.set-songs.store', $set), ['song_id' => Song::factory()->create()->id])
            ->assertJsonPath('data.songs.0.slots.*.part.name', ['Vocals', 'Lead guitar', 'Bass', 'Drums'])
            ->assertJsonPath('data.songs.0.slots.*.part.short_name', [null, 'Lead Gtr', null, null]);
    });

    it('moves songs up and down', function (): void {
        [$set, $owner] = runSet();
        $first = SetSong::factory()->for($set)->for(Song::factory()->create(['title' => 'One']))->create(['position' => 1]);
        SetSong::factory()->for($set)->for(Song::factory()->create(['title' => 'Two']))->create(['position' => 2]);

        $this->actingAs($owner)->postJson(route('api.v1.set-songs.move', $first), ['direction' => 'down'])
            ->assertOk()
            ->assertJsonPath('data.songs.*.title', ['Two', 'One']);
        $this->actingAs($owner)->postJson(route('api.v1.set-songs.move', $first), ['direction' => 'down'])
            ->assertJsonPath('data.songs.*.title', ['Two', 'One']);
    });

    it('rubs a song out and brings it back with its names', function (): void {
        [$set, , $helper] = runSet();
        $setSong = SetSong::factory()->for($set)->create();
        Slot::factory()->for($setSong)->forPart('drums')->takenBy(Person::factory()->account()->create())->create();

        $this->actingAs($helper)->deleteJson(route('api.v1.set-songs.destroy', $setSong))->assertNoContent();
        expect($set->setSongs()->count())->toBe(0);

        $this->actingAs($helper)->postJson(route('api.v1.set-songs.restore', $setSong))
            ->assertOk()
            ->assertJsonPath('data.songs.0.slots.0.part.name', 'Drums');
    });

    it("won't let someone outside the set add songs", function (): void {
        [$set] = runSet();

        $this->actingAs(User::factory()->create())->postJson(route('api.v1.set-songs.store', $set), ['song_id' => Song::factory()->create()->id])
            ->assertForbidden();
    });
});

describe('parts on a song', function (): void {
    it('adds a part from the list', function (): void {
        [$set, $owner] = runSet();
        $setSong = SetSong::factory()->for($set)->create();
        Slot::factory()->for($setSong)->forPart('vocals')->create(['position' => 1]);

        $this->actingAs($owner)->postJson(route('api.v1.set-songs.parts.store', $setSong), ['part_id' => partId('keys')])
            ->assertOk()
            ->assertJsonPath('data.songs.0.slots.*.part.name', ['Vocals', 'Keys']);
    });

    it('writes in a new part for everyone, and reuses one written the same way', function (): void {
        [$set, $owner] = runSet();
        $setSong = SetSong::factory()->for($set)->create();

        $this->actingAs($owner)->postJson(route('api.v1.set-songs.parts.store', $setSong), ['name' => ' trumpet '])
            ->assertJsonPath('data.songs.0.slots.0.part.name', 'Trumpet');
        $this->actingAs($owner)->postJson(route('api.v1.set-songs.parts.store', $setSong), ['name' => 'TRUMPET'])
            ->assertJsonPath('data.songs.0.slots.*.part.name', ['Trumpet', 'Trumpet']);

        expect(Part::query()->where('name', 'Trumpet')->sole())
            ->added_by_person_id->toBe($owner->person->id)
            ->is_standard->toBeFalse();
    });

    it("rubs out a part with someone's name on it, and Undo puts both back", function (): void {
        [$set, , $helper] = runSet();
        $jo = Person::factory()->account()->create(['name' => 'Jo']);
        $slot = Slot::factory()->for(SetSong::factory()->for($set))->forPart('drums')->takenBy($jo)->create();

        $this->actingAs($helper)->deleteJson(route('api.v1.slots.destroy', $slot))->assertNoContent();
        expect($slot->fresh()->trashed())->toBeTrue();

        $this->actingAs($helper)->postJson(route('api.v1.slots.restore', $slot))
            ->assertOk()
            ->assertJsonPath('data.songs.0.slots.0.person.name', 'Jo');
    });

    it('lists parts, the standard ones first', function (): void {
        Part::factory()->create(['name' => 'Accordion', 'position' => 0]);

        $names = $this->actingAs(User::factory()->create())->getJson(route('api.v1.parts.index'))->assertOk()->json('data.*.name');

        expect($names[0])->toBe('Vocals')->and(end($names))->toBe('Accordion');
    });
});

describe('the songbook', function (): void {
    it('finds songs however they are typed, standards first', function (): void {
        Song::factory()->create(['title' => 'Valerie', 'artist' => 'The Zutons']);
        Song::factory()->standard()->create(['title' => 'Valerie', 'artist' => 'Amy Winehouse']);
        Song::factory()->create(['title' => 'Superstition', 'artist' => 'Stevie Wonder']);

        $this->actingAs(User::factory()->create())->getJson(route('api.v1.songs.index', ['search' => 'VALER']))
            ->assertOk()
            ->assertJsonPath('data.*.artist', ['Amy Winehouse', 'The Zutons'])
            ->assertJsonPath('data.0.parts', ['Vocals', 'Lead guitar', 'Bass', 'Drums']);

        $this->actingAs(User::factory()->create())->getJson(route('api.v1.songs.index', ['search' => 'zutons']))
            ->assertJsonPath('data.*.title', ['Valerie']);
    });

    it('finds a song typed with who it is by, either way round', function (): void {
        Song::factory()->create(['title' => 'Enter Sandman', 'artist' => 'Metallica']);
        Song::factory()->create(['title' => 'Sad but True', 'artist' => 'Metallica']);
        $user = User::factory()->create();

        foreach (['Metallica - Enter Sandman', 'Enter Sandman – Metallica', 'enter sandman by metallica'] as $typed) {
            $this->actingAs($user)->getJson(route('api.v1.songs.index', ['search' => $typed]))
                ->assertOk()
                ->assertJsonPath('data.0.title', 'Enter Sandman');
        }
    });

    it('says which half is the song when writing a new one in', function (): void {
        Song::factory()->create(['title' => 'Peace Sells', 'artist' => 'Megadeth']);
        $user = User::factory()->create();
        $writtenAs = fn (string $typed) => $this->actingAs($user)->getJson(route('api.v1.songs.index', ['search' => $typed]))->json('meta.written_as');

        expect($writtenAs('Megadeth - Symphony of Destruction'))->toBe(['title' => 'Symphony of Destruction', 'artist' => 'Megadeth'])
            ->and($writtenAs('Symphony of Destruction - Megadeth'))->toBe(['title' => 'Symphony of Destruction', 'artist' => 'Megadeth'])
            ->and($writtenAs('Slayer - Raining Blood'))->toBe(['title' => 'Raining Blood', 'artist' => 'Slayer'])
            ->and($writtenAs('Hangar 18 by Megadeth'))->toBe(['title' => 'Hangar 18', 'artist' => 'Megadeth'])
            ->and($writtenAs('Stand by Me'))->toBeNull()
            ->and($writtenAs('Valerie'))->toBeNull();
    });

    it('writes a new song in with the default parts, and reuses one that is already there', function (): void {
        $user = User::factory()->create();

        $id = $this->actingAs($user)->postJson(route('api.v1.songs.store'), ['title' => 'Valerie (Live)', 'artist' => 'The Zutons'])
            ->assertCreated()
            ->assertJsonPath('data.parts', ['Vocals', 'Lead guitar', 'Bass', 'Drums'])
            ->json('data.id');

        $this->actingAs($user)->postJson(route('api.v1.songs.store'), ['title' => 'valerie', 'artist' => 'Zutons'])
            ->assertOk()
            ->assertJsonPath('data.id', $id);

        expect(Song::query()->sole())->added_by_person_id->toBe($user->person->id);
    });
});

describe('ticking songs off as played', function (): void {
    it('lets the people running the set tick a song off on the day, and untick it', function (): void {
        [$set, $owner, $helper] = runSet(['jam_id' => Jam::factory()->inSession()->create()->id]);
        $setSong = SetSong::factory()->for($set)->create();

        $this->actingAs($helper)->putJson(route('api.v1.set-songs.played', $setSong))
            ->assertOk()
            ->assertJsonPath('data.abilities.tick_off', true)
            ->assertJsonPath('data.songs.0.played_at', fn (?string $at): bool => $at !== null);
        expect($setSong->fresh()->played_at)->not->toBeNull();

        $this->actingAs($owner)->deleteJson(route('api.v1.set-songs.not-played', $setSong))
            ->assertOk()
            ->assertJsonPath('data.songs.0.played_at', null);
        expect($setSong->fresh()->played_at)->toBeNull();
    });

    it('lets admins tick off songs on any set', function (): void {
        [$set] = runSet(['jam_id' => Jam::factory()->inSession()->create()->id]);
        $setSong = SetSong::factory()->for($set)->create();

        $this->actingAs(User::factory()->admin()->create())->putJson(route('api.v1.set-songs.played', $setSong))->assertOk();

        expect($setSong->fresh()->played_at)->not->toBeNull();
    });

    it('lets the host and admins untick a song once the jam has finished, not the people running the set (user decision 2027-01-01)', function (): void {
        $host = User::factory()->create();
        $jam = Jam::factory()->create(['status' => JamStatus::Finished, 'host_person_id' => $host->person->id]);
        [$set, $owner] = runSet(['jam_id' => $jam->id]);
        $setSong = SetSong::factory()->for($set)->create(['played_at' => now()]);

        $this->actingAs($owner)->deleteJson(route('api.v1.set-songs.not-played', $setSong))
            ->assertForbidden()
            ->assertJsonPath('message', 'This jam has finished.');

        $this->actingAs($host)->deleteJson(route('api.v1.set-songs.not-played', $setSong))
            ->assertOk()
            ->assertJsonPath('data.abilities.tick_off', true);
        expect($setSong->fresh()->played_at)->toBeNull();

        $this->actingAs(User::factory()->admin()->create())->putJson(route('api.v1.set-songs.played', $setSong))->assertOk();
        expect($setSong->fresh()->played_at)->not->toBeNull();
    });

    it("refuses everyone else, and before the jam's day", function (): void {
        [$set, $owner] = runSet(['jam_id' => Jam::factory()->inSession()->create()->id]);
        $setSong = SetSong::factory()->for($set)->create();
        $this->actingAs(User::factory()->create())->putJson(route('api.v1.set-songs.played', $setSong))
            ->assertForbidden()
            ->assertJsonPath('message', 'Only the people running this set can tick songs off.');

        [$upcomingSet, $upcomingOwner] = runSet(['jam_id' => Jam::factory()->create()->id]);
        $this->actingAs($upcomingOwner)->putJson(route('api.v1.set-songs.played', SetSong::factory()->for($upcomingSet)->create()))
            ->assertForbidden()
            ->assertJsonPath('message', "This jam hasn't started yet.");

        expect($setSong->fresh()->played_at)->toBeNull();
    });

    it('lets them tick songs off on a jam that is on, even one dated later (put on early)', function (): void {
        [$set, $owner] = runSet(['jam_id' => Jam::factory()->inSession()->create(['starts_on' => today()->addWeeks(3)])->id]);
        $setSong = SetSong::factory()->for($set)->create();

        $this->actingAs($owner)->putJson(route('api.v1.set-songs.played', $setSong))
            ->assertOk()
            ->assertJsonPath('data.abilities.tick_off', true);
        expect($setSong->fresh()->played_at)->not->toBeNull();
    });

    it('locks once the jam has finished, except for admins', function (): void {
        [$set, $owner] = runSet(['jam_id' => Jam::factory()->finished()->create()->id]);
        $setSong = SetSong::factory()->for($set)->create();

        $this->actingAs($owner)->putJson(route('api.v1.set-songs.played', $setSong))
            ->assertForbidden()
            ->assertJsonPath('message', 'This jam has finished.');

        $this->actingAs(User::factory()->admin()->create())->putJson(route('api.v1.set-songs.played', $setSong))
            ->assertOk()
            ->assertJsonPath('data.abilities.tick_off', true);
    });
});

describe('after the jam has finished', function (): void {
    it('locks sets for the people running them, but lets admins put the record straight on any set', function (): void {
        [$set, $owner] = runSet(['jam_id' => Jam::factory()->finished()]);
        $admin = User::factory()->admin()->create();

        $this->actingAs($owner)->postJson(route('api.v1.set-songs.store', $set), ['song_id' => Song::factory()->create()->id])
            ->assertForbidden()
            ->assertJsonPath('message', 'This jam has finished.');

        $this->actingAs($admin)->getJson(route('api.v1.jams.show', $set->jam_id))
            ->assertJsonPath('data.sets.0.abilities', ['manage' => true, 'rename' => true, 'manage_helpers' => false, 'hand_over' => false, 'leave' => false, 'tick_off' => true, 'ask_to_play' => false, 'reset_played' => true, 'put_on_jam' => false, 'take_off_jam' => true, 'feature' => false, 'aim' => false, 'look_for_performers' => false]);
        $this->actingAs($admin)->postJson(route('api.v1.set-songs.store', $set), ['song_id' => Song::factory()->create()->id])->assertOk();
        $this->actingAs($admin)->patchJson(route('api.v1.sets.update', $set), ['version' => $set->fresh()->version, 'name' => 'Heavy hour'])->assertOk();

        expect($set->fresh())->name->toBe('Heavy hour')->setSongs->toHaveCount(1);
    });
});
