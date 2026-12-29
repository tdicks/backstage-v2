<?php

use App\Actions\Sets\AddSong;
use App\Enums\NoticeType;
use App\Models\Attendance;
use App\Models\Capability;
use App\Models\Jam;
use App\Models\Notice;
use App\Models\Part;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Song;
use App\Models\StandardSuggestion;
use App\Models\User;
use App\Support\Songbook\StandardSuggestions;

function partKeyed(string $key): Part
{
    return Part::query()->where('key', $key)->sole();
}

/** Plays the song once at each of this many different jams, the latest first. */
function playedAtJams(Song $song, int $jams): void
{
    foreach (range(1, $jams) as $weeksAgo) {
        SetSong::factory()->for(Set::factory()->for(Jam::factory()->finished()))->create(['song_id' => $song->id, 'played_at' => now()->subWeeks($weeksAgo)]);
    }
}

describe('the list', function (): void {
    it('lists songs A to Z with play counts and what you can play, and counts each tab', function (): void {
        $user = User::factory()->create();
        $rehab = Song::factory()->create(['title' => 'Rehab', 'artist' => 'Amy Winehouse']);
        $valerie = Song::factory()->standard()->create(['title' => 'Valerie', 'artist' => 'Amy Winehouse']);
        playedAtJams($valerie, 2);
        Capability::factory()->create(['person_id' => $user->person->id, 'song_id' => $rehab->id, 'part_id' => partKeyed('bass')->id]);

        $this->actingAs($user)->getJson(route('api.v1.songbook.index'))
            ->assertOk()
            ->assertJsonPath('data.0.title', 'Rehab')
            ->assertJsonPath('data.0.your_parts', ['Bass'])
            ->assertJsonPath('data.1.title', 'Valerie')
            ->assertJsonPath('data.1.is_standard', true)
            ->assertJsonPath('data.1.played_count', 2)
            ->assertJsonPath('meta.counts', ['all' => 2, 'standards' => 1, 'yours' => 1, 'suggested' => null, 'tonight' => null])
            ->assertJsonPath('meta.tonight', null);

        $this->actingAs($user)->getJson(route('api.v1.songbook.index', ['tab' => 'yours']))
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.title', 'Rehab');
        $this->actingAs($user)->getJson(route('api.v1.songbook.index', ['tab' => 'standards', 'search' => 'amy']))
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.title', 'Valerie');
    });

    it('sorts A to Z without "The", "A" or "An", with the page each letter starts on', function (): void {
        foreach (['The Bitter End', 'A Forest', 'An Echo', 'Creep', '99 Problems'] as $title) {
            Song::factory()->create(['title' => $title]);
        }

        $this->actingAs(User::factory()->create())->getJson(route('api.v1.songbook.index'))
            ->assertJsonPath('data.*.title', ['99 Problems', 'The Bitter End', 'Creep', 'An Echo', 'A Forest'])
            ->assertJsonPath('data.*.sort_letter', ['#', 'B', 'C', 'E', 'F'])
            ->assertJsonPath('meta.letters', [
                ['letter' => '#', 'page' => 1], ['letter' => 'B', 'page' => 1], ['letter' => 'C', 'page' => 1], ['letter' => 'E', 'page' => 1], ['letter' => 'F', 'page' => 1],
            ]);
    });

    it('gives the page a letter starts on when the list runs over several pages', function (): void {
        Song::factory()->count(50)->sequence(fn ($sequence): array => ['title' => 'Apple '.str_pad((string) $sequence->index, 2, '0', STR_PAD_LEFT)])->create();
        Song::factory()->create(['title' => 'Zebra']);

        $this->actingAs(User::factory()->create())->getJson(route('api.v1.songbook.index'))
            ->assertJsonPath('meta.letters', [['letter' => 'A', 'page' => 1], ['letter' => 'Z', 'page' => 2]]);
    });

    it('sorts by artist without "The", then by title', function (): void {
        Song::factory()->create(['title' => 'Somebody Told Me', 'artist' => 'The Killers']);
        Song::factory()->create(['title' => 'Mr. Brightside', 'artist' => 'The Killers']);
        Song::factory()->create(['title' => 'Back In Black', 'artist' => 'AC/DC']);
        Song::factory()->create(['title' => 'Valerie', 'artist' => 'Amy Winehouse']);

        $this->actingAs(User::factory()->create())->getJson(route('api.v1.songbook.index', ['order' => 'artist']))
            ->assertJsonPath('data.*.title', ['Back In Black', 'Valerie', 'Mr. Brightside', 'Somebody Told Me'])
            ->assertJsonPath('data.*.sort_letter', ['A', 'A', 'K', 'K'])
            ->assertJsonPath('data.*.artist_song_count', [1, 1, 2, 2])
            ->assertJsonPath('meta.letters', [['letter' => 'A', 'page' => 1], ['letter' => 'K', 'page' => 1]]);
    });

    it('sorts by most performed, ties going to the one played most recently', function (): void {
        $once = Song::factory()->create(['title' => 'Once']);
        $twiceLongAgo = Song::factory()->create(['title' => 'Twice long ago']);
        $twiceLately = Song::factory()->create(['title' => 'Twice lately']);
        Song::factory()->create(['title' => 'Never']);
        playedAtJams($once, 1);
        foreach ([[$twiceLongAgo, 20], [$twiceLongAgo, 21], [$twiceLately, 1], [$twiceLately, 22]] as [$song, $weeksAgo]) {
            SetSong::factory()->for(Set::factory()->for(Jam::factory()->finished()))->create(['song_id' => $song->id, 'played_at' => now()->subWeeks($weeksAgo)]);
        }

        $this->actingAs(User::factory()->create())->getJson(route('api.v1.songbook.index', ['order' => 'played']))
            ->assertJsonPath('data.*.title', ['Twice lately', 'Twice long ago', 'Once', 'Never'])
            ->assertJsonPath('data.0.sort_letter', null)
            ->assertJsonPath('meta.letters', []);
    });

    it('sorts by how many people can play it, counting each person once', function (): void {
        $user = User::factory()->create();
        $jo = User::factory()->create()->person;
        $known = Song::factory()->create(['title' => 'Known']);
        $lesser = Song::factory()->create(['title' => 'Lesser known']);
        Song::factory()->create(['title' => 'Unknown']);
        canPlay($user->person->id, $known, 'bass');
        canPlay($jo->id, $known, 'vocals');
        canPlay($jo->id, $lesser, 'vocals');
        canPlay($jo->id, $lesser, 'lead_guitar');

        $this->actingAs($user)->getJson(route('api.v1.songbook.index', ['order' => 'known']))
            ->assertJsonPath('data.*.title', ['Known', 'Lesser known', 'Unknown'])
            ->assertJsonPath('data.0.can_play', 2)
            ->assertJsonPath('data.1.can_play', 1);
    });

    it('shows admins the suggested songs, with who suggested them', function (): void {
        $song = Song::factory()->create(['title' => 'Superstition']);
        $priya = User::factory()->create(['name' => 'Priya']);
        $priya->person->update(['name' => 'Priya']);
        StandardSuggestion::factory()->for($song)->create(['person_id' => $priya->person->id]);
        StandardSuggestion::factory()->for($song)->byBackstage(4)->create();

        $this->actingAs(User::factory()->admin()->create())->getJson(route('api.v1.songbook.index', ['tab' => 'suggested']))
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.suggestion', ['by' => ['Priya'], 'by_backstage' => true, 'reason' => 'Played at 4 jams in the last year'])
            ->assertJsonPath('meta.counts.suggested', 1);
    });
});

describe('part badges and tonight', function (): void {
    /** Says this person can play these parts on the song. */
    function canPlay(int $personId, Song $song, string ...$parts): void
    {
        foreach ($parts as $part) {
            Capability::factory()->create(['person_id' => $personId, 'song_id' => $song->id, 'part_id' => partKeyed($part)->id]);
        }
    }

    it('gives each song a badge per usual part with how many can play it, and yours too', function (): void {
        $user = User::factory()->create();
        $jo = User::factory()->create()->person;
        $sam = User::factory()->create()->person;
        $song = Song::factory()->create(['title' => 'Superstition']);
        $song->usualParts()->attach([partKeyed('vocals')->id => ['position' => 1], partKeyed('drums')->id => ['position' => 2]]);
        canPlay($user->person->id, $song, 'vocals', 'keys');
        canPlay($jo->id, $song, 'vocals');
        canPlay($sam->id, $song, 'bass');

        $this->actingAs($user)->getJson(route('api.v1.songbook.index'))
            ->assertJsonPath('data.0.can_play', 3)
            ->assertJsonPath('data.0.parts', [
                ['id' => partKeyed('vocals')->id, 'name' => 'Vocals', 'short_name' => null, 'can_play' => 2, 'is_yours' => true],
                ['id' => partKeyed('drums')->id, 'name' => 'Drums', 'short_name' => null, 'can_play' => 0, 'is_yours' => false],
                ['id' => partKeyed('keys')->id, 'name' => 'Keys', 'short_name' => null, 'can_play' => 1, 'is_yours' => true],
            ]);
    });

    it('uses the default parts for a song with none of its own', function (): void {
        Song::factory()->create();

        $names = collect($this->actingAs(User::factory()->create())->getJson(route('api.v1.songbook.index'))->json('data.0.parts'))->pluck('name');

        expect($names->all())->toBe(AddSong::defaultParts()->pluck('name')->all());
    });

    it('lists what the people here tonight can play, best known among them first, counting only them', function (): void {
        $user = User::factory()->create();
        $jo = User::factory()->create()->person;
        $away = User::factory()->create()->person;
        $jam = Jam::factory()->inSession()->create(['name' => 'Friday jam']);
        Attendance::factory()->checkedIn()->create(['jam_id' => $jam->id, 'person_id' => $user->person->id]);
        Attendance::factory()->checkedIn()->create(['jam_id' => $jam->id, 'person_id' => $jo->id]);
        Attendance::factory()->create(['jam_id' => $jam->id, 'person_id' => $away->id]);
        $valerie = Song::factory()->standard()->create(['title' => 'Valerie']);
        $rehab = Song::factory()->create(['title' => 'Rehab']);
        $nobody = Song::factory()->create(['title' => 'Back to Black']);
        canPlay($jo->id, $valerie, 'vocals');
        canPlay($user->person->id, $rehab, 'bass');
        canPlay($jo->id, $rehab, 'vocals');
        canPlay($away->id, $nobody, 'vocals');
        canPlay($away->id, $rehab, 'drums');

        $this->actingAs($user)->getJson(route('api.v1.songbook.index', ['tab' => 'tonight', 'order' => 'known']))
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.title', 'Rehab')
            ->assertJsonPath('data.0.can_play', 2)
            ->assertJsonPath('data.1.title', 'Valerie')
            ->assertJsonPath('meta.counts.tonight', 2)
            ->assertJsonPath('meta.tonight', ['jam_id' => $jam->id, 'name' => 'Friday jam', 'day_word' => 'tonight', 'people' => 2, 'counting' => 'here']);

        $drums = collect($this->actingAs($user)->getJson(route('api.v1.songbook.index', ['tab' => 'tonight']))->json('data.0.parts'))->firstWhere('name', 'Drums');
        expect($drums['can_play'])->toBe(0);
    });

    it('counts who said they are going until anyone checks in', function (): void {
        $this->travelTo(now()->setTimezone((string) config('app.jam_timezone'))->setTime(12, 0));
        $user = User::factory()->create();
        $jam = Jam::factory()->create(['starts_on' => now()->setTimezone((string) config('app.jam_timezone'))->toDateString(), 'start_time' => '20:00']);
        Attendance::factory()->create(['jam_id' => $jam->id, 'person_id' => $user->person->id]);

        $this->actingAs($user)->getJson(route('api.v1.songbook.index'))
            ->assertJsonPath('meta.tonight.counting', 'going')
            ->assertJsonPath('meta.tonight.people', 1);
    });

    it('falls back to every song when there is no jam tonight', function (): void {
        Song::factory()->create(['title' => 'Valerie']);

        $this->actingAs(User::factory()->create())->getJson(route('api.v1.songbook.index', ['tab' => 'tonight']))
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('meta.counts.tonight', null);
    });

    it("tells the song's page who is at tonight's jam", function (): void {
        $user = User::factory()->create();
        $jam = Jam::factory()->inSession()->create();
        Attendance::factory()->checkedIn()->create(['jam_id' => $jam->id, 'person_id' => $user->person->id]);
        $song = Song::factory()->create();

        $this->actingAs($user)->getJson(route('api.v1.songs.show', $song))
            ->assertJsonPath('data.tonight', ['counting' => 'here', 'person_ids' => [$user->person->id], 'day_word' => 'tonight']);
    });
});

describe("a song's page", function (): void {
    it('lists the sets it is coming up on and every set it was played in, newest first (agreed 2026-12-29)', function (): void {
        $user = User::factory()->create();
        $song = Song::factory()->create();
        $later = Jam::factory()->create(['name' => 'February jam', 'starts_on' => today()->addWeeks(5)]);
        $sooner = Jam::factory()->create(['name' => 'Friday jam', 'starts_on' => today()->addWeek()]);
        SetSong::factory()->for(Set::factory()->for($later)->create(['name' => 'Late show']))->create(['song_id' => $song->id]);
        SetSong::factory()->for(Set::factory()->for($sooner)->create(['name' => 'Heavy hour']))->create(['song_id' => $song->id]);
        SetSong::factory()->for(Set::factory()->planned()->create(['owner_person_id' => $user->person->id, 'name' => 'Soul corner']))->create(['song_id' => $song->id]);
        SetSong::factory()->for(Set::factory()->planned()->create(['name' => 'Someone else’s plan']))->create(['song_id' => $song->id]);
        SetSong::factory()->for(Set::factory()->for(Jam::factory()->finished())->create(['name' => 'Not played']))->create(['song_id' => $song->id]);
        foreach (['Older' => 3, 'Newer' => 1] as $name => $weeksAgo) {
            SetSong::factory()->for(Set::factory()->for(Jam::factory()->finished())->create(['name' => $name]))->create(['song_id' => $song->id, 'played_at' => now()->subWeeks($weeksAgo)]);
        }

        $this->actingAs($user)->getJson(route('api.v1.songs.show', $song))
            ->assertOk()
            ->assertJsonPath('data.coming_up.*.set', ['Heavy hour', 'Late show', 'Soul corner'])
            ->assertJsonPath('data.coming_up.0.jam', 'Friday jam')
            ->assertJsonPath('data.coming_up.2.jam_id', null)
            ->assertJsonPath('data.played.count', 2)
            ->assertJsonPath('data.played.sets.*.set', ['Newer', 'Older']);
    });

    it('shows who can play it, when it was played and the sets you could add it to', function (): void {
        $user = User::factory()->create();
        $song = Song::factory()->create(['title' => 'Superstition']);
        $song->usualParts()->attach([partKeyed('vocals')->id => ['position' => 1], partKeyed('bass')->id => ['position' => 2]]);
        $user->person->parts()->attach(partKeyed('bass'));
        $kerry = User::factory()->create()->person;
        $kerry->update(['name' => 'Kerry']);
        Capability::factory()->create(['person_id' => $kerry->id, 'song_id' => $song->id, 'part_id' => partKeyed('bass')->id]);
        playedAtJams($song, 1);
        $jam = Jam::factory()->create(['name' => 'Friday jam']);
        $yourSet = Set::factory()->for($jam)->create(['owner_person_id' => $user->person->id, 'name' => 'Soul corner']);
        $alreadyOn = Set::factory()->for($jam)->create(['owner_person_id' => $user->person->id, 'name' => 'Heavy hour']);
        SetSong::factory()->for($alreadyOn)->create(['song_id' => $song->id]);
        Set::factory()->for(Jam::factory()->finished())->create(['owner_person_id' => $user->person->id]);

        $this->actingAs($user)->getJson(route('api.v1.songs.show', $song))
            ->assertOk()
            ->assertJsonPath('data.usual_parts.1.name', 'Bass')
            ->assertJsonPath('data.offered_parts', [['id' => partKeyed('vocals')->id, 'name' => 'Vocals'], ['id' => partKeyed('bass')->id, 'name' => 'Bass']])
            ->assertJsonPath('data.players.0.part.name', 'Bass')
            ->assertJsonPath('data.players.0.people.0.name', 'Kerry')
            ->assertJsonPath('data.played.count', 1)
            ->assertJsonCount(2, 'data.your_sets')
            ->assertJsonPath('data.your_sets.0.jam', 'Friday jam')
            ->assertJsonFragment(['id' => $yourSet->id, 'is_on_it' => false, 'also_on' => 'Heavy hour'])
            ->assertJsonFragment(['id' => $alreadyOn->id, 'is_on_it' => true, 'also_on' => null])
            ->assertJsonPath('data.new_set_jam.name', 'Friday jam')
            ->assertJsonPath('data.abilities', ['edit' => false, 'mark_standard' => false, 'suggest_standard' => true]);
    });

    it('lets you say what you can play on it, and change your mind', function (): void {
        $user = User::factory()->create();
        $song = Song::factory()->create();
        $song->usualParts()->attach([partKeyed('vocals')->id => ['position' => 1], partKeyed('bass')->id => ['position' => 2]]);

        $this->actingAs($user)->putJson(route('api.v1.songs.my-parts', $song), ['part_ids' => [partKeyed('bass')->id, partKeyed('vocals')->id]])
            ->assertOk()
            ->assertJsonCount(2, 'data.your_parts');
        $this->actingAs($user)->putJson(route('api.v1.songs.my-parts', $song), ['part_ids' => [partKeyed('vocals')->id]])
            ->assertJsonPath('data.your_parts', [partKeyed('vocals')->id]);

        expect(Capability::query()->where('person_id', $user->person->id)->pluck('part_id')->all())->toBe([partKeyed('vocals')->id]);
    });

    it("only offers the parts listed on it, and won't take another", function (): void {
        $user = User::factory()->create();
        $user->person->parts()->attach(partKeyed('drums'));
        $song = Song::factory()->create();
        $song->usualParts()->attach([partKeyed('vocals')->id => ['position' => 1]]);
        Capability::factory()->create(['person_id' => $user->person->id, 'song_id' => $song->id, 'part_id' => partKeyed('bass')->id]);

        $this->actingAs($user)->getJson(route('api.v1.songs.show', $song))
            ->assertJsonPath('data.offered_parts', [['id' => partKeyed('vocals')->id, 'name' => 'Vocals'], ['id' => partKeyed('bass')->id, 'name' => 'Bass']]);

        $this->actingAs($user)->putJson(route('api.v1.songs.my-parts', $song), ['part_ids' => [partKeyed('bass')->id, partKeyed('drums')->id]])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['part_ids' => 'You can only say you play the parts listed on this song.']);

        $this->actingAs($user)->putJson(route('api.v1.songs.my-parts', $song), ['part_ids' => [partKeyed('vocals')->id]])
            ->assertOk()
            ->assertJsonPath('data.your_parts', [partKeyed('vocals')->id]);
    });

    it('lets whoever added it, and admins, fix it and choose its usual parts', function (): void {
        $adder = User::factory()->create();
        $song = Song::factory()->create(['title' => 'valerie', 'artist' => 'amy winehouse', 'added_by_person_id' => $adder->person->id]);

        $this->actingAs($adder)->patchJson(route('api.v1.songs.update', $song), ['title' => 'Valerie', 'artist' => 'Amy Winehouse'])
            ->assertOk()
            ->assertJsonPath('data.title', 'Valerie')
            ->assertJsonPath('data.abilities.edit', true);
        $this->actingAs(User::factory()->admin()->create())->putJson(route('api.v1.songs.usual-parts', $song), ['part_ids' => [partKeyed('drums')->id, partKeyed('vocals')->id]])
            ->assertOk()
            ->assertJsonPath('data.usual_parts.0.name', 'Drums');
        $this->actingAs(User::factory()->create())->patchJson(route('api.v1.songs.update', $song), ['title' => 'Nope'])
            ->assertForbidden();
    });

    it("refuses a fix that makes it a song that's already in the songbook", function (): void {
        Song::factory()->create(['title' => 'Valerie', 'artist' => 'Amy Winehouse']);
        $typo = Song::factory()->create(['title' => 'Valery', 'artist' => 'Amy Winehouse']);

        $this->actingAs(User::factory()->admin()->create())->patchJson(route('api.v1.songs.update', $typo), ['title' => 'Valerie (Live)'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['title' => 'An admin can merge the two.']);
    });
});

describe('standards', function (): void {
    it('lets members suggest a standard, and take it back', function (): void {
        $user = User::factory()->create();
        $song = Song::factory()->create();

        $this->actingAs($user)->postJson(route('api.v1.songs.suggestions.store', $song))
            ->assertOk()
            ->assertJsonPath('data.you_suggested', true)
            ->assertJsonPath('data.abilities.suggest_standard', false)
            ->assertJsonPath('data.suggestion', null);
        $this->actingAs($user)->deleteJson(route('api.v1.songs.suggestions.destroy', $song))
            ->assertJsonPath('data.you_suggested', false);

        expect(StandardSuggestion::query()->count())->toBe(0);
    });

    it('marks a standard, tells whoever suggested it, and takes that back on Undo', function (): void {
        $song = Song::factory()->create(['title' => 'Superstition']);
        $priya = User::factory()->create()->person;
        StandardSuggestion::factory()->for($song)->create(['person_id' => $priya->id]);
        StandardSuggestion::factory()->for($song)->byBackstage()->create();
        $admin = User::factory()->admin()->create();

        $this->actingAs($admin)->putJson(route('api.v1.songs.standard', $song))->assertOk()->assertJsonPath('data.is_standard', true);

        $notice = Notice::query()->where('person_id', $priya->id)->sole();
        expect($notice->type)->toBe(NoticeType::StandardAccepted)
            ->and($notice->text())->toBe('Superstition is now a standard')
            ->and(StandardSuggestion::query()->open()->count())->toBe(0);

        $this->actingAs($admin)->deleteJson(route('api.v1.songs.not-standard', $song))->assertOk()->assertJsonPath('data.is_standard', false);

        expect(Notice::query()->where('person_id', $priya->id)->exists())->toBeFalse()
            ->and(StandardSuggestion::query()->open()->count())->toBe(2);
    });

    it('answers "Not now" without telling anyone, and reopens on Undo', function (): void {
        $song = Song::factory()->create();
        StandardSuggestion::factory()->for($song)->create();
        $admin = User::factory()->admin()->create();

        $this->actingAs($admin)->postJson(route('api.v1.songs.suggestions.not-now', $song))->assertOk();
        expect(StandardSuggestion::query()->open()->count())->toBe(0)
            ->and(Notice::query()->count())->toBe(0);

        $this->actingAs($admin)->postJson(route('api.v1.songs.suggestions.reopen', $song))->assertOk();
        expect(StandardSuggestion::query()->open()->count())->toBe(1);

        $this->actingAs(User::factory()->create())->postJson(route('api.v1.songs.suggestions.not-now', $song))->assertForbidden();
        $this->actingAs(User::factory()->create())->putJson(route('api.v1.songs.standard', $song))->assertForbidden();
    });

    it('suggests a song itself once it has been played at three jams in a year', function (): void {
        $song = Song::factory()->create();
        playedAtJams($song, 2);
        $suggestions = app(StandardSuggestions::class);

        expect($suggestions->check($song))->toBeNull();

        playedAtJams($song, 1);
        expect($suggestions->check($song))->jam_count->toBe(3)
            ->and($suggestions->check($song))->toBeNull();
    });

    it('waits after "Not now" until the song is played at more jams', function (): void {
        $song = Song::factory()->create();
        playedAtJams($song, 3);
        $suggestions = app(StandardSuggestions::class);
        $suggestions->check($song);
        $song->standardSuggestions()->update(['outcome' => StandardSuggestion::NotNow, 'answered_at' => now()]);

        expect($suggestions->check($song))->toBeNull();

        playedAtJams($song, 1);
        expect($suggestions->check($song))->jam_count->toBe(4);
    });

    it('never suggests a standard, and ignores plays over a year ago', function (): void {
        $standard = Song::factory()->standard()->create();
        playedAtJams($standard, 3);
        $old = Song::factory()->create();
        foreach (range(1, 3) as $i) {
            SetSong::factory()->for(Set::factory()->for(Jam::factory()->finished()))->create(['song_id' => $old->id, 'played_at' => now()->subMonths(13)]);
        }

        expect(app(StandardSuggestions::class)->checkAll())->toBe(0);
    });

    it('checks when a song is ticked off as played', function (): void {
        $song = Song::factory()->create();
        playedAtJams($song, 2);
        $owner = User::factory()->create();
        $setSong = SetSong::factory()->for(Set::factory()->for(Jam::factory()->inSession())->create(['owner_person_id' => $owner->person->id]))->create(['song_id' => $song->id]);

        $this->actingAs($owner)->putJson(route('api.v1.set-songs.played', $setSong))->assertOk();

        expect($song->standardSuggestions()->open()->whereNull('person_id')->exists())->toBeTrue();
    });
});
