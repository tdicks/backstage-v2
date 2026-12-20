<?php

use App\Enums\NoticeType;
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
    it('lists standards first with play counts and what you can play, and counts each tab', function (): void {
        $user = User::factory()->create();
        $rehab = Song::factory()->create(['title' => 'Rehab', 'artist' => 'Amy Winehouse']);
        $valerie = Song::factory()->standard()->create(['title' => 'Valerie', 'artist' => 'Amy Winehouse']);
        playedAtJams($valerie, 2);
        Capability::factory()->create(['person_id' => $user->person->id, 'song_id' => $rehab->id, 'part_id' => partKeyed('bass')->id]);

        $this->actingAs($user)->getJson(route('api.v1.songbook.index'))
            ->assertOk()
            ->assertJsonPath('data.0.title', 'Valerie')
            ->assertJsonPath('data.0.is_standard', true)
            ->assertJsonPath('data.0.played_count', 2)
            ->assertJsonPath('data.1.title', 'Rehab')
            ->assertJsonPath('data.1.your_parts', ['Bass'])
            ->assertJsonPath('meta.counts', ['all' => 2, 'standards' => 1, 'yours' => 1, 'suggested' => null]);

        $this->actingAs($user)->getJson(route('api.v1.songbook.index', ['tab' => 'yours']))
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.title', 'Rehab');
        $this->actingAs($user)->getJson(route('api.v1.songbook.index', ['tab' => 'standards', 'search' => 'amy']))
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.title', 'Valerie');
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

describe("a song's page", function (): void {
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
