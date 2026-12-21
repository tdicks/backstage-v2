<?php

use App\Models\Jam;
use App\Models\Notice;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Song;
use App\Models\User;

/**
 * Priya's set at a jam Hana hosts, with three songs in order.
 *
 * @return array{set: Set, songs: list<SetSong>, priya: User, hana: User}
 */
function orderedSet(): array
{
    $priya = User::factory()->create();
    $priya->person->update(['name' => 'Priya']);
    $hana = User::factory()->create();
    $hana->person->update(['name' => 'Hana']);
    $jam = Jam::factory()->create(['host_person_id' => $hana->person->id]);
    $set = Set::factory()->for($jam)->create(['owner_person_id' => $priya->person->id, 'name' => 'Pop set']);
    $songs = collect(['One', 'Two', 'Three'])->map(fn (string $title, int $index): SetSong => SetSong::factory()
        ->for($set)->for(Song::factory()->create(['title' => $title]))->create(['position' => $index + 1]))->all();

    return ['set' => $set, 'songs' => $songs, 'priya' => $priya, 'hana' => $hana];
}

/** @return list<string> */
function priyaTold(User $priya): array
{
    return Notice::query()->where('person_id', $priya->person->id)->unread()->oldest('id')->get()->map->text()->all();
}

describe('the description', function (): void {
    it('lets the people running the set write it, and rubs it out when emptied', function (): void {
        ['set' => $set, 'priya' => $priya] = orderedSet();

        $this->actingAs($priya)->patchJson(route('api.v1.sets.update', $set), ['version' => $set->version, 'description' => '  Upbeat pop to get people dancing.  '])
            ->assertOk()
            ->assertJsonPath('data.description', 'Upbeat pop to get people dancing.');

        $this->actingAs($priya)->patchJson(route('api.v1.sets.update', $set), ['version' => $set->version + 1, 'description' => ''])
            ->assertOk()
            ->assertJsonPath('data.description', null);

        expect(priyaTold($priya))->toBe([]);
    });

    it('keeps it short and refuses people outside the set', function (): void {
        ['set' => $set, 'priya' => $priya] = orderedSet();

        $this->actingAs($priya)->patchJson(route('api.v1.sets.update', $set), ['version' => $set->version, 'description' => str_repeat('a', 201)])
            ->assertJsonValidationErrors('description');
        $this->actingAs(User::factory()->create())->patchJson(route('api.v1.sets.update', $set), ['version' => $set->version, 'description' => 'Mine now'])
            ->assertForbidden();
    });

    it("tells the owner when the jam's host changes it", function (): void {
        ['set' => $set, 'priya' => $priya, 'hana' => $hana] = orderedSet();

        $this->actingAs($hana)->patchJson(route('api.v1.sets.update', $set), ['version' => $set->version, 'description' => 'Short and loud'])->assertOk();
        $this->actingAs($hana)->patchJson(route('api.v1.sets.update', $set), ['version' => $set->version + 1, 'description' => 'Short and very loud'])->assertOk();

        expect(priyaTold($priya))->toBe(['Hana (host) changed Pop set: rewrote the description']);
    });
});

describe('song notes', function (): void {
    it('writes, changes and rubs out a note', function (): void {
        ['set' => $set, 'songs' => [$one], 'priya' => $priya] = orderedSet();

        $this->actingAs($priya)->patchJson(route('api.v1.set-songs.update', $one), ['note' => ' Capo 2 '])
            ->assertOk()
            ->assertJsonPath('data.songs.0.note', 'Capo 2');

        $this->actingAs($priya)->patchJson(route('api.v1.set-songs.update', $one), ['note' => ''])
            ->assertJsonPath('data.songs.0.note', null);
    });

    it('keeps it short and refuses people outside the set', function (): void {
        ['songs' => [$one], 'priya' => $priya] = orderedSet();

        $this->actingAs($priya)->patchJson(route('api.v1.set-songs.update', $one), ['note' => str_repeat('a', 121)])
            ->assertJsonValidationErrors('note');
        $this->actingAs(User::factory()->create())->patchJson(route('api.v1.set-songs.update', $one), ['note' => 'Mine'])
            ->assertForbidden();
    });

    it("tells the owner when the jam's host writes one", function (): void {
        ['songs' => [$one], 'priya' => $priya, 'hana' => $hana] = orderedSet();

        $this->actingAs($hana)->patchJson(route('api.v1.set-songs.update', $one), ['note' => 'Slow intro'])->assertOk();

        expect(priyaTold($priya))->toBe(['Hana (host) changed Pop set: wrote a note on One']);
    });
});

describe('the song order', function (): void {
    it('puts the songs in a new order', function (): void {
        ['set' => $set, 'songs' => [$one, $two, $three], 'priya' => $priya] = orderedSet();

        $this->actingAs($priya)->putJson(route('api.v1.sets.song-order', $set), ['set_song_ids' => [$three->id, $one->id, $two->id]])
            ->assertOk()
            ->assertJsonPath('data.songs.*.title', ['Three', 'One', 'Two']);
    });

    it('needs every song on the set, once', function (): void {
        ['set' => $set, 'songs' => [$one, $two, $three], 'priya' => $priya] = orderedSet();
        $elsewhere = SetSong::factory()->create();

        $this->actingAs($priya)->putJson(route('api.v1.sets.song-order', $set), ['set_song_ids' => [$one->id, $two->id]])
            ->assertJsonValidationErrors('set_song_ids');
        $this->actingAs($priya)->putJson(route('api.v1.sets.song-order', $set), ['set_song_ids' => [$one->id, $two->id, $elsewhere->id]])
            ->assertJsonValidationErrors('set_song_ids');
        $this->actingAs($priya)->putJson(route('api.v1.sets.song-order', $set), ['set_song_ids' => [$one->id, $one->id, $three->id]])
            ->assertJsonValidationErrors('set_song_ids.1');
    });

    it('keeps songs already played where they are', function (): void {
        ['set' => $set, 'songs' => [$one, $two, $three], 'priya' => $priya] = orderedSet();
        $one->forceFill(['played_at' => now()])->save();

        $this->actingAs($priya)->putJson(route('api.v1.sets.song-order', $set), ['set_song_ids' => [$two->id, $one->id, $three->id]])
            ->assertJsonValidationErrors(['set_song_ids' => 'Songs already played stay where they are.']);
        $this->actingAs($priya)->putJson(route('api.v1.sets.song-order', $set), ['set_song_ids' => [$one->id, $three->id, $two->id]])
            ->assertJsonPath('data.songs.*.title', ['One', 'Three', 'Two']);
    });

    it('refuses people outside the set', function (): void {
        ['set' => $set, 'songs' => [$one, $two, $three]] = orderedSet();

        $this->actingAs(User::factory()->create())->putJson(route('api.v1.sets.song-order', $set), ['set_song_ids' => [$three->id, $two->id, $one->id]])
            ->assertForbidden();
    });

    it('tells the owner once when the host reorders, and takes it back on Undo', function (): void {
        ['set' => $set, 'songs' => [$one, $two, $three], 'priya' => $priya, 'hana' => $hana] = orderedSet();

        $this->actingAs($hana)->putJson(route('api.v1.sets.song-order', $set), ['set_song_ids' => [$two->id, $one->id, $three->id]])->assertOk();
        $this->actingAs($hana)->putJson(route('api.v1.sets.song-order', $set), ['set_song_ids' => [$two->id, $three->id, $one->id]])->assertOk();

        expect(priyaTold($priya))->toBe(['Hana (host) changed Pop set: reordered the songs']);

        $this->actingAs($hana)->putJson(route('api.v1.sets.song-order', $set), ['set_song_ids' => [$one->id, $two->id, $three->id], 'undo' => true])
            ->assertJsonPath('data.songs.*.title', ['One', 'Two', 'Three']);

        expect(priyaTold($priya))->toBe([]);
    });
});
