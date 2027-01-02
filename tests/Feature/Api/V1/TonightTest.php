<?php

use App\Enums\JamStatus;
use App\Models\Attendance;
use App\Models\FreeJamPlayer;
use App\Models\Jam;
use App\Models\Notice;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\User;
use App\Notifications\PhoneNotice;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Schedule;

beforeEach(function (): void {
    $this->travelTo(now()->setTimezone((string) config('app.jam_timezone'))->setTime(21, 0)->utc());
});

/**
 * Tonight's jam, hosted by Hannah: Early doors (two songs, Jo on bass on the first) then Heavy hour
 * (one song).
 *
 * @return array{jam: Jam, host: User, jo: User, early: Set, heavy: Set, first: SetSong, second: SetSong, third: SetSong}
 */
function tonightJam(JamStatus $status = JamStatus::InSession): array
{
    $host = User::factory()->create();
    $jo = User::factory()->create();
    $jam = Jam::factory()->create(['status' => $status, 'starts_on' => today((string) config('app.jam_timezone'))->toDateString(), 'start_time' => '20:00']);
    $jam->forceFill(['host_person_id' => $host->person->id])->save();
    $early = Set::factory()->for($jam)->create(['name' => 'Early doors', 'position' => 1]);
    $heavy = Set::factory()->for($jam)->create(['name' => 'Heavy hour', 'position' => 2]);
    $first = SetSong::factory()->for($early)->create(['position' => 1]);
    $second = SetSong::factory()->for($early)->create(['position' => 2]);
    $third = SetSong::factory()->for($heavy)->create(['position' => 1]);
    Slot::factory()->for($first)->forPart('bass')->create(['person_id' => $jo->person->id]);

    if ($status === JamStatus::InSession) {
        // Early doors is on stage.
        $jam->forceFill(['on_stage_set_id' => $early->id])->save();
    }

    return compact('jam', 'host', 'jo', 'early', 'heavy', 'first', 'second', 'third');
}

describe('starting and finishing', function (): void {
    it('lets the host start the jam on the day, and take it back', function (): void {
        ['jam' => $jam, 'host' => $host] = tonightJam(JamStatus::Upcoming);

        $this->actingAs(User::factory()->create())->postJson(route('api.v1.tonight.start', $jam))
            ->assertForbidden()
            ->assertJsonPath('message', 'Only the host or an admin can start the jam.');
        $this->actingAs($host)->getJson(route('api.v1.jams.show', $jam))
            ->assertJsonPath('data.abilities.start_jam', true)
            ->assertJsonPath('data.tonight.goes_live_at', '20:00')
            ->assertJsonPath('data.tonight.now', null)
            ->assertJsonPath('data.tonight.sets.0.place', 1);

        // Agreed 2026-12-24: the jam goes live with nothing on, until the host starts the first set.
        $this->actingAs($host)->postJson(route('api.v1.tonight.start', $jam))
            ->assertOk()
            ->assertJsonPath('data.status', 'in_session')
            ->assertJsonPath('data.tonight.now', null)
            ->assertJsonPath('data.tonight.sets.0', ['set_id' => $jam->sets()->first()->id, 'state' => 'to_come', 'place' => 1]);
        $this->actingAs($host)->postJson(route('api.v1.tonight.start-set', [$jam, $jam->sets()->first()]))
            ->assertJsonPath('data.tonight.now.set_song_id', $jam->sets()->first()->setSongs()->first()->id)
            ->assertJsonPath('data.tonight.sets.0.state', 'on_now');
        $this->actingAs($host)->deleteJson(route('api.v1.tonight.clear-stage', $jam))->assertJsonPath('data.tonight.now', null);
        $this->actingAs($host)->deleteJson(route('api.v1.tonight.unstart', $jam))->assertJsonPath('data.status', 'upcoming');
    });

    it("won't start a jam before its day", function (): void {
        $jam = Jam::factory()->create();

        $this->actingAs(User::factory()->admin()->create())->postJson(route('api.v1.tonight.start', $jam))
            ->assertForbidden()
            ->assertJsonPath('message', "This jam isn't on today.");
    });

    it('never starts by itself, and says once the start time has passed (user decision 2026-12-30)', function (): void {
        $this->travelTo(now((string) config('app.jam_timezone'))->setTime(19, 0));
        ['jam' => $jam, 'host' => $host] = tonightJam(JamStatus::Upcoming);

        $this->actingAs($host)->getJson(route('api.v1.jams.show', $jam))->assertOk()->assertJsonPath('data.tonight.is_due', false);

        $this->travel(90)->minutes();
        $this->artisan('schedule:run')->assertSuccessful();

        expect($jam->fresh()->status)->toBe(JamStatus::Upcoming);
        $this->actingAs($host)->getJson(route('api.v1.jams.show', $jam))->assertOk()->assertJsonPath('data.tonight.is_due', true);
    });

    it('runs nothing every minute, so the app can scale to zero', function (): void {
        $events = collect(Schedule::events())->map(fn ($event): string => $event->expression);

        expect($events)->not->toBeEmpty()->and($events->contains('* * * * *'))->toBeFalse();
    });

    it('finishes a jam nobody started once its day is over, and leaves today’s alone', function (): void {
        $past = Jam::factory()->create(['status' => JamStatus::Upcoming, 'starts_on' => today((string) config('app.jam_timezone'))->subDay()->toDateString(), 'is_taking_names' => true]);
        ['jam' => $today] = tonightJam(JamStatus::Upcoming);

        $this->artisan('jams:close-past')->expectsOutput('1 jams closed')->assertSuccessful();

        expect($past->fresh()->status)->toBe(JamStatus::Finished)
            ->and($past->fresh()->is_taking_names)->toBeFalse()
            ->and($today->fresh()->status)->toBe(JamStatus::Upcoming);
    });

    it('only finishes when the host or an admin says so, and can be opened again', function (): void {
        ['jam' => $jam, 'host' => $host, 'jo' => $jo] = tonightJam();

        $this->actingAs($jo)->postJson(route('api.v1.tonight.finish', $jam))->assertForbidden();
        $this->actingAs($host)->postJson(route('api.v1.tonight.finish', $jam))
            ->assertOk()
            ->assertJsonPath('data.status', 'finished')
            ->assertJsonPath('data.tonight', null)
            ->assertJsonPath('data.abilities.reopen_jam', true);
        $this->actingAs($jo)->getJson(route('api.v1.jams.show', $jam))->assertJsonPath('data.abilities.reopen_jam', false);
        $this->actingAs($host)->deleteJson(route('api.v1.tonight.reopen', $jam))
            ->assertJsonPath('data.status', 'in_session')
            ->assertJsonPath('data.abilities.reopen_jam', false);
    });
});

describe('moving the jam on', function (): void {
    it('ticks off the song on now with Next song, and clears the stage after its last song', function (): void {
        ['jam' => $jam, 'host' => $host, 'first' => $first, 'second' => $second, 'third' => $third, 'early' => $early] = tonightJam();

        $this->actingAs($host)->postJson(route('api.v1.tonight.next', $jam), ['from' => $first->id])
            ->assertOk()
            ->assertJsonPath('data.tonight.now.set_song_id', $second->id);
        $this->actingAs($host)->postJson(route('api.v1.tonight.next', $jam), ['from' => $second->id])
            ->assertJsonPath('data.tonight.now', null)
            ->assertJsonPath('data.tonight.sets.0', ['set_id' => $early->id, 'state' => 'played', 'place' => null])
            ->assertJsonPath('data.tonight.sets.1', ['set_id' => $third->set_id, 'state' => 'to_come', 'place' => 1]);
        $this->actingAs($host)->postJson(route('api.v1.tonight.start-set', [$jam, $third->set_id]))
            ->assertJsonPath('data.tonight.now.set_id', $third->set_id)
            ->assertJsonPath('data.tonight.now.set_song_id', $third->id);

        expect($first->fresh()->played_at)->not->toBeNull()
            ->and($early->fresh()->played_at)->not->toBeNull()
            ->and(Notice::query()->count())->toBe(0);
    });

    it('starts a set when nothing is on: the host or an admin, ahead of the rest, and not over one that is on', function (): void {
        ['jam' => $jam, 'host' => $host, 'jo' => $jo, 'early' => $early, 'heavy' => $heavy, 'third' => $third] = tonightJam();

        $this->actingAs($host)->postJson(route('api.v1.tonight.start-set', [$jam, $heavy]))
            ->assertConflict()
            ->assertJsonPath('message', 'Something is already on.');
        $jam->forceFill(['on_stage_set_id' => null])->save();
        $this->actingAs($jo)->postJson(route('api.v1.tonight.start-set', [$jam, $heavy]))->assertForbidden();
        $this->actingAs($host)->postJson(route('api.v1.tonight.start-set', [$jam, $heavy]))
            ->assertOk()
            ->assertJsonPath('data.tonight.now.set_song_id', $third->id)
            ->assertJsonPath('data.tonight.sets.*.set_id', [$heavy->id, $early->id]);
    });

    it('says when someone else already moved it on', function (): void {
        ['jam' => $jam, 'host' => $host, 'first' => $first, 'second' => $second] = tonightJam();

        $this->actingAs($host)->postJson(route('api.v1.tonight.next', $jam), ['from' => $first->id])->assertOk();
        $this->actingAs($host)->postJson(route('api.v1.tonight.next', $jam), ['from' => $first->id])
            ->assertConflict()
            ->assertJsonPath('message', 'The jam has already moved on.')
            ->assertJsonPath('data.tonight.now.set_song_id', $second->id);
    });

    it('skips a song, ends a set early, and puts it all back on Undo', function (): void {
        ['jam' => $jam, 'host' => $host, 'first' => $first, 'second' => $second, 'third' => $third] = tonightJam();

        $this->actingAs($host)->postJson(route('api.v1.tonight.skip', $jam), ['from' => $first->id])
            ->assertJsonPath('data.tonight.now.set_song_id', $second->id)
            ->assertJsonPath('data.sets.0.songs.0.is_skipped', true);
        $this->actingAs($host)->postJson(route('api.v1.tonight.end-set', $jam), ['from' => $second->id])
            ->assertJsonPath('data.tonight.now', null)
            ->assertJsonPath('data.tonight.sets.0.state', 'played');

        $this->actingAs($host)->postJson(route('api.v1.tonight.back', [$jam, $second]))->assertJsonPath('data.tonight.now.set_song_id', $second->id);
        $this->actingAs($host)->postJson(route('api.v1.tonight.back', [$jam, $first]))
            ->assertJsonPath('data.tonight.now.set_song_id', $first->id)
            ->assertJsonPath('data.sets.0.songs.0.is_skipped', false);

        expect($second->fresh()->played_at)->toBeNull();
    });

    it("lets whoever's on stage move it on, but nobody else", function (): void {
        ['jam' => $jam, 'jo' => $jo, 'first' => $first] = tonightJam();
        $stranger = User::factory()->create();

        $this->actingAs($stranger)->getJson(route('api.v1.jams.show', $jam))->assertJsonPath('data.abilities.move_on', false);
        $this->actingAs($stranger)->postJson(route('api.v1.tonight.next', $jam), ['from' => $first->id])
            ->assertForbidden()
            ->assertJsonPath('message', 'Only the host, admins and whoever is on stage can move the jam on.');

        $this->actingAs($jo)->getJson(route('api.v1.jams.show', $jam))
            ->assertJsonPath('data.abilities.move_on', true)
            ->assertJsonPath('data.abilities.arrange', false);
        $this->actingAs($jo)->postJson(route('api.v1.tonight.next', $jam), ['from' => $first->id])->assertOk();
    });
});

describe('free jams (user decision 2027-01-02)', function (): void {
    it('lets the host and admins add one at the end of the order, named or just "Free jam", 5 to 60 minutes', function (): void {
        ['jam' => $jam, 'host' => $host, 'jo' => $jo, 'early' => $early, 'heavy' => $heavy] = tonightJam();

        $this->actingAs($jo)->postJson(route('api.v1.tonight.free-jams.store', $jam), ['name' => null, 'minutes' => 15])->assertForbidden();
        $this->actingAs($host)->postJson(route('api.v1.tonight.free-jams.store', $jam), ['name' => null, 'minutes' => 7])->assertJsonValidationErrors('minutes');
        $this->actingAs($host)->postJson(route('api.v1.tonight.free-jams.store', $jam), ['name' => null, 'minutes' => 65])->assertJsonValidationErrors('minutes');

        $response = $this->actingAs($host)->postJson(route('api.v1.tonight.free-jams.store', $jam), ['name' => '  ', 'minutes' => 15])->assertOk();

        $freeJam = Set::query()->where('jam_id', $jam->id)->whereNotNull('free_jam_minutes')->sole();
        expect($freeJam->name)->toBe('Free jam')
            ->and($freeJam->is_taking_names)->toBeFalse();
        $response->assertJsonPath('data.tonight.sets.*.set_id', [$early->id, $heavy->id, $freeJam->id])
            ->assertJsonPath('data.sets.2.free_jam', ['minutes' => 15, 'ran_minutes' => null, 'notes' => null, 'players' => []])
            ->assertJsonPath('data.sets.2.description', null)
            ->assertJsonPath('data.sets.2.songs', [])
            ->assertJsonPath('data.sets.0.free_jam', null);

        $this->actingAs($host)->postJson(route('api.v1.tonight.free-jams.store', $jam), ['name' => 'Birthday band', 'minutes' => 20])
            ->assertJsonPath('data.sets.3.name', 'Birthday band');
        expect(Notice::query()->count())->toBe(0);
    });

    it('takes a description, notes only the host and admins see, and who’s playing: app people and written-in names', function (): void {
        ['jam' => $jam, 'host' => $host, 'jo' => $jo] = tonightJam();
        $details = [
            'name' => 'Birthday band',
            'minutes' => 15,
            'description' => ' Happy 40th, Jo! ',
            'notes' => 'Dave needs the house bass.',
            'players' => [['person_id' => $jo->person->id, 'name' => null], ['person_id' => null, 'name' => 'Dave (Jo’s cousin)']],
        ];

        $this->actingAs($host)->postJson(route('api.v1.tonight.free-jams.store', $jam), [...$details, 'description' => str_repeat('a', 141)])->assertJsonValidationErrors('description');
        $this->actingAs($host)->postJson(route('api.v1.tonight.free-jams.store', $jam), [...$details, 'notes' => str_repeat('a', 501)])->assertJsonValidationErrors('notes');
        $this->actingAs($host)->postJson(route('api.v1.tonight.free-jams.store', $jam), [...$details, 'players' => array_fill(0, 13, ['person_id' => null, 'name' => 'Someone'])])->assertJsonValidationErrors('players');
        $this->actingAs($host)->postJson(route('api.v1.tonight.free-jams.store', $jam), [...$details, 'players' => [['person_id' => null, 'name' => null]]])->assertJsonValidationErrors('players.0.name');

        $this->actingAs($host)->postJson(route('api.v1.tonight.free-jams.store', $jam), $details)
            ->assertOk()
            ->assertJsonPath('data.sets.2.description', 'Happy 40th, Jo!')
            ->assertJsonPath('data.sets.2.free_jam.notes', 'Dave needs the house bass.')
            ->assertJsonPath('data.sets.2.free_jam.players.0.person.id', $jo->person->id)
            ->assertJsonPath('data.sets.2.free_jam.players.0.name', $jo->person->name)
            ->assertJsonPath('data.sets.2.free_jam.players.1', ['person' => null, 'name' => 'Dave (Jo’s cousin)']);

        // Members see who's playing and the description, never the notes.
        $this->actingAs($jo)->getJson(route('api.v1.jams.show', $jam))
            ->assertJsonPath('data.sets.2.description', 'Happy 40th, Jo!')
            ->assertJsonPath('data.sets.2.free_jam.notes', null)
            ->assertJsonCount(2, 'data.sets.2.free_jam.players');

        // Edit replaces who's playing.
        $freeJam = Set::query()->where('name', 'Birthday band')->sole();
        $this->actingAs($host)->putJson(route('api.v1.tonight.free-jams.update', [$jam, $freeJam]), ['name' => 'Birthday band', 'minutes' => 15, 'description' => '', 'notes' => null, 'players' => [['person_id' => null, 'name' => 'Dave']]])
            ->assertOk()
            ->assertJsonPath('data.sets.2.description', null)
            ->assertJsonPath('data.sets.2.free_jam.notes', null)
            ->assertJsonPath('data.sets.2.free_jam.players', [['person' => null, 'name' => 'Dave']]);
    });

    it('tells the people from the app on it when it goes on, not written-in names or the host', function (): void {
        Notification::fake();
        ['jam' => $jam, 'host' => $host, 'jo' => $jo] = tonightJam();
        $jam->forceFill(['on_stage_set_id' => null])->save();
        $jo->updatePushSubscription('https://push.example.com/jo', 'key', 'token', 'aes128gcm');
        $freeJam = Set::factory()->for($jam)->freeJam()->create(['name' => 'Birthday band', 'position' => 3]);
        FreeJamPlayer::factory()->for($freeJam)->create(['person_id' => $jo->person->id]);
        FreeJamPlayer::factory()->for($freeJam)->writtenIn('Dave')->create(['position' => 2]);

        $this->actingAs($host)->postJson(route('api.v1.tonight.start-set', [$jam, $freeJam]))->assertOk();

        Notification::assertSentTo($jo, PhoneNotice::class, fn (PhoneNotice $notice): bool => $notice->title === 'You’re on stage: Birthday band'
            && $notice->body === $jam->name.' · free jam'
            && $notice->url === '/jams/'.$jam->id);
        Notification::assertNotSentTo($host, PhoneNotice::class);
    });

    it('can be added on any jam still to come, but not one that has finished', function (): void {
        ['jam' => $jam, 'host' => $host] = tonightJam(JamStatus::Upcoming);
        $jam->forceFill(['starts_on' => now()->addWeek()->toDateString()])->save();

        $this->actingAs($host)->postJson(route('api.v1.tonight.free-jams.store', $jam), ['name' => null, 'minutes' => 15])->assertOk();
        $jam->forceFill(['status' => JamStatus::Finished])->save();
        $this->actingAs($host)->postJson(route('api.v1.tonight.free-jams.store', $jam), ['name' => null, 'minutes' => 15])->assertForbidden();
    });

    it('changes its name and length, and only a free jam', function (): void {
        ['jam' => $jam, 'host' => $host, 'jo' => $jo, 'early' => $early] = tonightJam();
        $freeJam = Set::factory()->for($jam)->freeJam()->create(['position' => 3]);

        $this->actingAs($jo)->putJson(route('api.v1.tonight.free-jams.update', [$jam, $freeJam]), ['name' => 'Mine', 'minutes' => 30])->assertForbidden();
        $this->actingAs($host)->putJson(route('api.v1.tonight.free-jams.update', [$jam, $early]), ['name' => 'Nope', 'minutes' => 30])->assertJsonValidationErrors('set');
        $this->actingAs($host)->putJson(route('api.v1.tonight.free-jams.update', [$jam, $freeJam]), ['name' => 'Birthday band', 'minutes' => 25])
            ->assertOk()
            ->assertJsonPath('data.sets.2.name', 'Birthday band')
            ->assertJsonPath('data.sets.2.free_jam.minutes', 25);
    });

    it('starts like a set, with no song on now, and Finished records how long it ran', function (): void {
        ['jam' => $jam, 'host' => $host, 'heavy' => $heavy] = tonightJam();
        $jam->forceFill(['on_stage_set_id' => null])->save();
        $freeJam = Set::factory()->for($jam)->freeJam()->create(['position' => 3]);

        $this->actingAs($host)->postJson(route('api.v1.tonight.start-set', [$jam, $freeJam]))
            ->assertOk()
            ->assertJsonPath('data.tonight.now', ['set_id' => $freeJam->id, 'set_song_id' => null, 'since' => now()->toIso8601String()])
            ->assertJsonPath('data.tonight.sets.0', ['set_id' => $freeJam->id, 'state' => 'on_now', 'place' => 1]);
        expect(Notice::query()->count())->toBe(0);

        $this->travel(18)->minutes();
        $this->actingAs($host)->postJson(route('api.v1.tonight.finish-set', [$jam, $freeJam]))
            ->assertOk()
            ->assertJsonPath('data.tonight.now', null)
            ->assertJsonPath('data.sets.2.free_jam', ['minutes' => 15, 'ran_minutes' => 18, 'notes' => null, 'players' => []])
            ->assertJsonPath('data.sets.2.mark', 'played');

        $this->actingAs($host)->postJson(route('api.v1.tonight.start-set', [$jam, $heavy]))->assertOk();
    });

    it('goes straight on from the empty stage with start', function (): void {
        ['jam' => $jam, 'host' => $host] = tonightJam();
        $jam->forceFill(['on_stage_set_id' => null])->save();

        $response = $this->actingAs($host)->postJson(route('api.v1.tonight.free-jams.store', $jam), ['name' => 'Birthday band', 'minutes' => 15, 'start' => true])->assertOk();

        $freeJam = Set::query()->where('name', 'Birthday band')->sole();
        $response->assertJsonPath('data.tonight.now.set_id', $freeJam->id)
            ->assertJsonPath('data.tonight.sets.0.set_id', $freeJam->id);
    });

    it('takes one out of the order and puts it back, but not while it is on stage', function (): void {
        ['jam' => $jam, 'host' => $host, 'jo' => $jo, 'early' => $early] = tonightJam();
        $freeJam = Set::factory()->for($jam)->freeJam()->create(['position' => 3]);

        $this->actingAs($jo)->deleteJson(route('api.v1.tonight.free-jams.destroy', [$jam, $freeJam]))->assertForbidden();
        $this->actingAs($host)->deleteJson(route('api.v1.tonight.free-jams.destroy', [$jam, $early]))->assertJsonValidationErrors('set');
        $this->actingAs($host)->deleteJson(route('api.v1.tonight.free-jams.destroy', [$jam, $freeJam]))->assertOk()->assertJsonCount(2, 'data.sets');
        $this->actingAs($host)->postJson(route('api.v1.tonight.free-jams.restore', [$jam, $freeJam]))->assertOk()->assertJsonCount(3, 'data.sets');

        $jam->forceFill(['on_stage_set_id' => $freeJam->id])->save();
        $this->actingAs($host)->deleteJson(route('api.v1.tonight.free-jams.destroy', [$jam, $freeJam]))->assertJsonValidationErrors('set');
    });

    it('is played when another set is put on over it', function (): void {
        ['jam' => $jam, 'host' => $host, 'heavy' => $heavy] = tonightJam();
        $freeJam = Set::factory()->for($jam)->freeJam()->create(['position' => 3]);
        $jam->forceFill(['on_stage_set_id' => $freeJam->id, 'on_stage_at' => now()])->save();
        $freeJam->forceFill(['started_at' => now()])->save();

        $this->actingAs($host)->postJson(route('api.v1.tonight.on-now', [$jam, $heavy]))->assertOk();
        expect($freeJam->fresh()->played_at)->not->toBeNull();
    });

    it('stays out of the Sets list and search', function (): void {
        ['jam' => $jam, 'host' => $host] = tonightJam();
        Set::factory()->for($jam)->freeJam()->create(['position' => 3, 'owner_person_id' => $host->person->id, 'name' => 'Hosts jam']);
        Set::factory()->for($jam)->create(['position' => 4, 'owner_person_id' => $host->person->id, 'name' => 'Hosts jam songs']);

        $this->actingAs($host)->getJson(route('api.v1.sets.index', ['filter' => 'everyone']))->assertOk()
            ->assertJsonFragment(['name' => 'Hosts jam songs'])->assertJsonMissing(['name' => 'Hosts jam']);
        $this->actingAs($host)->getJson(route('api.v1.search', ['search' => 'Hosts jam']))->assertOk()
            ->assertJsonFragment(['name' => 'Hosts jam songs'])->assertJsonMissing(['name' => 'Hosts jam']);
    });
});

describe('the running order', function (): void {
    it('changes the order sets play in without moving them on the sheet', function (): void {
        ['jam' => $jam, 'host' => $host, 'early' => $early, 'heavy' => $heavy] = tonightJam();
        $jam->forceFill(['on_stage_set_id' => null])->save();

        $this->actingAs($host)->putJson(route('api.v1.tonight.running-order', $jam), ['set_ids' => [$heavy->id, $early->id]])
            ->assertOk()
            ->assertJsonPath('data.tonight.now', null)
            ->assertJsonPath('data.tonight.sets.*.set_id', [$heavy->id, $early->id])
            ->assertJsonPath('data.tonight.sets.1.place', 2)
            ->assertJsonPath('data.sets.*.id', [$early->id, $heavy->id]);

        $this->actingAs($host)->putJson(route('api.v1.tonight.running-order', $jam), ['set_ids' => [$heavy->id]])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['set_ids' => 'The running order needs every set on this jam, once each.']);
        $this->actingAs(User::factory()->create())->putJson(route('api.v1.tonight.running-order', $jam), ['set_ids' => [$early->id, $heavy->id]])->assertForbidden();
    });

    it('puts a set on now, ending the one that was on if any of it was played', function (): void {
        ['jam' => $jam, 'host' => $host, 'early' => $early, 'heavy' => $heavy, 'first' => $first, 'second' => $second, 'third' => $third] = tonightJam();

        $this->actingAs($host)->postJson(route('api.v1.tonight.next', $jam), ['from' => $first->id]);
        $this->actingAs($host)->postJson(route('api.v1.tonight.on-now', [$jam, $heavy]))
            ->assertJsonPath('data.tonight.now.set_song_id', $third->id)
            ->assertJsonPath('data.tonight.sets.*.state', ['on_now', 'played']);

        // Undo: the order back, and the strip back on the song that was on.
        $this->actingAs($host)->putJson(route('api.v1.tonight.running-order', $jam), ['set_ids' => [$early->id, $heavy->id]]);
        $this->actingAs($host)->postJson(route('api.v1.tonight.back', [$jam, $second]))->assertJsonPath('data.tonight.now.set_song_id', $second->id);
    });

    it('puts a set that has not started back to second', function (): void {
        ['jam' => $jam, 'host' => $host, 'early' => $early, 'heavy' => $heavy] = tonightJam();

        $this->actingAs($host)->postJson(route('api.v1.tonight.on-now', [$jam, $heavy]))
            ->assertJsonPath('data.tonight.sets', [
                ['set_id' => $heavy->id, 'state' => 'on_now', 'place' => 1],
                ['set_id' => $early->id, 'state' => 'to_come', 'place' => 2],
            ]);
    });

    it('skips a set tonight and brings it back', function (): void {
        ['jam' => $jam, 'host' => $host, 'early' => $early, 'third' => $third, 'first' => $first] = tonightJam();

        $this->actingAs($host)->putJson(route('api.v1.tonight.skip-set', [$jam, $early]))
            ->assertJsonPath('data.tonight.now', null)
            ->assertJsonPath('data.tonight.sets.0.state', 'skipped')
            ->assertJsonPath('data.tonight.sets.1.place', 1);
        $this->actingAs($host)->deleteJson(route('api.v1.tonight.bring-back', [$jam, $early]))->assertJsonPath('data.tonight.now.set_song_id', $first->id);
    });

    it("marks a set as played, ticking off what's left, and takes it back", function (): void {
        ['jam' => $jam, 'host' => $host, 'early' => $early, 'first' => $first, 'second' => $second, 'third' => $third] = tonightJam();

        $ticked = $this->actingAs($host)->putJson(route('api.v1.tonight.set-played', [$jam, $early]))
            ->assertJsonPath('data.tonight.now', null)
            ->assertJsonPath('meta.ticked', [$first->id, $second->id])
            ->json('meta.ticked');

        $this->actingAs($host)->postJson(route('api.v1.tonight.set-not-played', [$jam, $early]), ['set_song_ids' => $ticked])
            ->assertJsonPath('data.tonight.now.set_song_id', $first->id);

        expect($first->fresh()->played_at)->toBeNull();
    });

    it('can be arranged on the day, before the jam starts', function (): void {
        ['jam' => $jam, 'host' => $host, 'early' => $early, 'heavy' => $heavy] = tonightJam(JamStatus::Upcoming);
        $tomorrow = Jam::factory()->create();
        $tomorrow->forceFill(['host_person_id' => $host->person->id])->save();

        $this->actingAs($host)->putJson(route('api.v1.tonight.running-order', $jam), ['set_ids' => [$heavy->id, $early->id]])
            ->assertJsonPath('data.tonight.sets.0', ['set_id' => $heavy->id, 'state' => 'to_come', 'place' => 1]);
        $this->actingAs($host)->getJson(route('api.v1.jams.show', $tomorrow))
            ->assertJsonPath('data.abilities.arrange', false)
            ->assertJsonPath('data.tonight', null);
    });
});

describe('planning the order before the day (user decision 2027-01-01)', function (): void {
    it('lets the host and admins move and skip sets on any upcoming jam, with the order in `plan` for them alone', function (): void {
        ['jam' => $jam, 'host' => $host, 'jo' => $jo, 'early' => $early, 'heavy' => $heavy] = tonightJam(JamStatus::Upcoming);
        $jam->forceFill(['starts_on' => today((string) config('app.jam_timezone'))->addWeeks(2)->toDateString()])->save();

        $this->actingAs($host)->getJson(route('api.v1.jams.show', $jam))
            ->assertOk()
            ->assertJsonPath('data.tonight', null)
            ->assertJsonPath('data.plan.sets.*.set_id', [$early->id, $heavy->id])
            ->assertJsonPath('data.abilities.plan', true)
            ->assertJsonPath('data.abilities.arrange', false);
        $this->actingAs($jo)->getJson(route('api.v1.jams.show', $jam))
            ->assertOk()
            ->assertJsonPath('data.plan', null)
            ->assertJsonPath('data.abilities.plan', false);

        $this->actingAs($host)->putJson(route('api.v1.tonight.running-order', $jam), ['set_ids' => [$heavy->id, $early->id]])
            ->assertOk()
            ->assertJsonPath('data.plan.sets.*.set_id', [$heavy->id, $early->id])
            ->assertJsonPath('data.plan.sets.0.place', 1);
        $this->actingAs($host)->putJson(route('api.v1.tonight.skip-set', [$jam, $early]))
            ->assertOk()
            ->assertJsonPath('data.plan.sets.1.state', 'skipped');
        $this->actingAs($host)->deleteJson(route('api.v1.tonight.bring-back', [$jam, $early]))->assertOk();

        // Putting a set on now, and everything else about the night, waits for the day.
        $this->actingAs($host)->postJson(route('api.v1.tonight.on-now', [$jam, $early]))->assertForbidden();
        $this->actingAs($jo)->putJson(route('api.v1.tonight.running-order', $jam), ['set_ids' => [$early->id, $heavy->id]])->assertForbidden();
        $this->actingAs($jo)->putJson(route('api.v1.tonight.skip-set', [$jam, $early]))->assertForbidden();
    });

    it('says who is going and who said maybe, by name, for the host and admins until check-in opens', function (): void {
        ['jam' => $jam, 'host' => $host, 'jo' => $jo] = tonightJam(JamStatus::Upcoming);
        $jam->forceFill(['starts_on' => today((string) config('app.jam_timezone'))->addWeek()->toDateString()])->save();
        $jo->person->update(['name' => 'Jo']);
        $kit = User::factory()->create();
        $kit->person->update(['name' => 'Kit']);
        $rob = User::factory()->create();
        Attendance::factory()->for($jam)->for($jo->person)->create();
        Attendance::factory()->for($jam)->for($kit->person)->create(['status' => 'maybe']);
        Attendance::factory()->for($jam)->for($rob->person)->notComing()->create();

        $this->actingAs($host)->getJson(route('api.v1.jams.show', $jam))
            ->assertOk()
            ->assertJsonPath('data.answers.going.*.name', ['Jo'])
            ->assertJsonPath('data.answers.maybe.*.name', ['Kit']);
        $this->actingAs($jo)->getJson(route('api.v1.jams.show', $jam))->assertJsonPath('data.answers', null);

        // Who's here takes over once check-in opens.
        ['jam' => $live, 'host' => $liveHost] = tonightJam();
        $this->actingAs($liveHost)->getJson(route('api.v1.jams.show', $live))->assertJsonPath('data.answers', null);
    });

    it('keeps a set’s aimed time for the host and admins: members aren’t told the order (user decision 2027-01-01)', function (): void {
        ['jam' => $jam, 'host' => $host, 'jo' => $jo, 'heavy' => $heavy] = tonightJam();
        $heavy->forceFill(['aimed_at' => '21:30'])->save();

        $this->actingAs($host)->getJson(route('api.v1.jams.show', $jam))->assertJsonPath('data.sets.1.aimed_at', '21:30');
        $this->actingAs($jo)->getJson(route('api.v1.jams.show', $jam))->assertJsonPath('data.sets.1.aimed_at', null);
    });

    it('stops planning once the jam has finished', function (): void {
        ['jam' => $jam, 'host' => $host, 'early' => $early, 'heavy' => $heavy] = tonightJam(JamStatus::Finished);

        $this->actingAs($host)->putJson(route('api.v1.tonight.running-order', $jam), ['set_ids' => [$heavy->id, $early->id]])->assertForbidden();
        $this->actingAs($host)->getJson(route('api.v1.jams.show', $jam))->assertJsonPath('data.plan', null)->assertJsonPath('data.abilities.plan', false);
    });
});

describe('not played', function (): void {
    it('puts a played set back in line after the set on now, and Undo puts everything back', function (): void {
        ['jam' => $jam, 'host' => $host, 'early' => $early, 'heavy' => $heavy, 'first' => $first, 'second' => $second, 'third' => $third] = tonightJam();
        $this->actingAs($host)->postJson(route('api.v1.tonight.next', $jam), ['from' => $first->id])->assertOk();
        $this->actingAs($host)->postJson(route('api.v1.tonight.skip', $jam), ['from' => $second->id])
            ->assertJsonPath('data.tonight.now', null);
        $this->actingAs($host)->postJson(route('api.v1.tonight.start-set', [$jam, $heavy]))
            ->assertJsonPath('data.tonight.now.set_song_id', $third->id);

        $was = $this->actingAs($host)->postJson(route('api.v1.tonight.reset-set', [$jam, $early]))
            ->assertOk()
            ->assertJsonPath('data.tonight.now.set_song_id', $third->id)
            ->assertJsonPath('data.tonight.sets.0', ['set_id' => $heavy->id, 'state' => 'on_now', 'place' => 1])
            ->assertJsonPath('data.tonight.sets.1', ['set_id' => $early->id, 'state' => 'to_come', 'place' => 2])
            ->assertJsonPath('meta.was.running_order', [$early->id, $heavy->id])
            ->json('meta.was');

        expect($first->fresh()->played_at)->toBeNull()
            ->and($second->fresh()->skipped_at)->toBeNull()
            ->and($early->fresh()->played_at)->toBeNull();

        $this->actingAs($host)->postJson(route('api.v1.tonight.restore-set', [$jam, $early]), $was)
            ->assertOk()
            ->assertJsonPath('data.tonight.sets.0', ['set_id' => $early->id, 'state' => 'played', 'place' => null])
            ->assertJsonPath('data.tonight.now.set_song_id', $third->id);

        expect($first->fresh()->played_at)->not->toBeNull()
            ->and($second->fresh()->skipped_at)->not->toBeNull()
            ->and($early->fresh()->played_at)->not->toBeNull();
    });

    it('lets the host and admins reset a set after the jam has finished (user decision 2027-01-01)', function (): void {
        ['jam' => $jam, 'host' => $host, 'jo' => $jo, 'early' => $early, 'first' => $first] = tonightJam(JamStatus::Finished);
        $first->forceFill(['played_at' => now()])->save();
        $admin = User::factory()->admin()->create();

        $this->actingAs($jo)->getJson(route('api.v1.jams.show', $jam))->assertJsonPath('data.sets.0.abilities.reset_played', false);
        $this->actingAs($host)->getJson(route('api.v1.jams.show', $jam))
            ->assertJsonPath('data.sets.0.abilities.reset_played', true)
            ->assertJsonPath('data.sets.0.songs.0.song_id', $first->song_id);
        $this->actingAs($host)->postJson(route('api.v1.tonight.reset-set', [$jam, $early]))
            ->assertOk()
            ->assertJsonPath('data.status', 'finished')
            ->assertJsonPath('meta.was.songs.0.id', $first->id);
        expect($first->fresh()->played_at)->toBeNull();

        $first->forceFill(['played_at' => now()])->save();
        $this->actingAs($admin)->postJson(route('api.v1.tonight.reset-set', [$jam, $early]))->assertOk();
        expect($first->fresh()->played_at)->toBeNull();
    });

    it('sends each set’s own mark, since Finished and Skip can mark a set with none of its songs ticked', function (): void {
        ['jam' => $jam, 'host' => $host, 'early' => $early, 'heavy' => $heavy] = tonightJam(JamStatus::Finished);
        $early->forceFill(['played_at' => now()])->save();
        $heavy->forceFill(['skipped_at' => now()])->save();

        $this->actingAs($host)->getJson(route('api.v1.jams.show', $jam))
            ->assertJsonPath('data.sets.0.mark', 'played')
            ->assertJsonPath('data.sets.1.mark', 'skipped')
            ->assertJsonPath('data.sets.0.abilities.reset_played', true);
    });

    it('lets the host reset a set before the day too, once something on it was ticked', function (): void {
        ['jam' => $jam, 'host' => $host, 'early' => $early] = tonightJam(JamStatus::Upcoming);
        $jam->forceFill(['starts_on' => today((string) config('app.jam_timezone'))->addWeek()->toDateString()])->save();

        $this->actingAs($host)->getJson(route('api.v1.jams.show', $jam))->assertJsonPath('data.sets.0.abilities.reset_played', true);
    });

    it("won't reset a set for anyone but the host and admins, even whoever runs it", function (): void {
        ['jam' => $jam, 'jo' => $jo, 'early' => $early] = tonightJam();
        $early->forceFill(['owner_person_id' => $jo->person->id])->save();

        $this->actingAs($jo)->postJson(route('api.v1.tonight.reset-set', [$jam, $early]))
            ->assertForbidden()
            ->assertJsonPath('message', 'Only the host or an admin can mark a set as not played.');
    });
});

describe('ticking songs off like a pen', function (): void {
    /** Early doors with four songs, on stage: the song on now follows the host's ticks. */
    function fourSongSet(): array
    {
        ['jam' => $jam, 'host' => $host, 'early' => $early, 'first' => $first, 'second' => $second, 'heavy' => $heavy] = tonightJam();
        $third = SetSong::factory()->for($early)->create(['position' => 3]);
        $fourth = SetSong::factory()->for($early)->create(['position' => 4]);

        return [$jam, $host, $early, $heavy, [$first, $second, $third, $fourth]];
    }

    $nowOf = fn (Jam $jam, User $host): mixed => test()->actingAs($host)->getJson(route('api.v1.jams.show', $jam))->json('data.tonight.now.set_song_id');

    it('moves the song on now to the first one left after the furthest tick', function () use ($nowOf): void {
        [$jam, $host, , , $songs] = fourSongSet();
        expect($nowOf($jam, $host))->toBe($songs[0]->id);

        // Nobody sang the second song: the host ticks the first, then the third.
        $this->actingAs($host)->putJson(route('api.v1.set-songs.played', $songs[0]))->assertOk();
        expect($nowOf($jam, $host))->toBe($songs[1]->id);
        $this->actingAs($host)->putJson(route('api.v1.set-songs.played', $songs[2]))->assertOk();
        expect($nowOf($jam, $host))->toBe($songs[3]->id);

        // A tick taken off puts it back.
        $this->actingAs($host)->deleteJson(route('api.v1.set-songs.not-played', $songs[2]))->assertOk();
        expect($nowOf($jam, $host))->toBe($songs[1]->id);
    });

    it("keeps the set on stage with nothing left after the furthest tick until it's finished, with Undo (agreed 2026-12-25)", function (): void {
        [$jam, $host, $early, $heavy, $songs] = fourSongSet();
        $since = $jam->fresh()->on_stage_at;

        $this->actingAs($host)->putJson(route('api.v1.set-songs.played', $songs[0]));
        $this->actingAs($host)->putJson(route('api.v1.set-songs.played', $songs[2]));
        $this->actingAs($host)->putJson(route('api.v1.set-songs.played', $songs[3]));

        // Still on stage, with no song on now: the host says when it's finished.
        $this->actingAs($host)->getJson(route('api.v1.jams.show', $jam))
            ->assertJsonPath('data.tonight.now.set_id', $early->id)
            ->assertJsonPath('data.tonight.now.set_song_id', null)
            ->assertJsonPath('data.tonight.sets.0', ['set_id' => $early->id, 'state' => 'on_now', 'place' => 1]);
        expect($early->fresh()->played_at)->toBeNull();

        $this->actingAs($host)->postJson(route('api.v1.tonight.finish-set', [$jam, $early]))
            ->assertOk()
            ->assertJsonPath('data.tonight.now', null)
            ->assertJsonPath('data.tonight.sets.0', ['set_id' => $early->id, 'state' => 'played', 'place' => null])
            ->assertJsonPath('data.tonight.sets.1', ['set_id' => $heavy->id, 'state' => 'to_come', 'place' => 1]);
        // The second song was never ticked, so it counts as not played.
        expect($early->fresh()->played_at)->not->toBeNull()
            ->and($songs[1]->fresh()->played_at)->toBeNull();

        // Undo: back on stage as it was, from when it first went on.
        $this->actingAs($host)->postJson(route('api.v1.tonight.back-on-stage', [$jam, $early]), ['since' => $since->toIso8601String()])
            ->assertOk()
            ->assertJsonPath('data.tonight.now.set_id', $early->id)
            ->assertJsonPath('data.tonight.now.set_song_id', null);
        expect($early->fresh()->played_at)->toBeNull();

        // A second Finished for a set that's no longer on stage is refused.
        $this->actingAs($host)->postJson(route('api.v1.tonight.finish-set', [$jam, $early]))->assertOk();
        $this->actingAs($host)->postJson(route('api.v1.tonight.finish-set', [$jam, $early]))->assertConflict();
    });

    it('takes a set off stage to come back later, keeping its ticks, and picks up the gap when it goes on again', function () use ($nowOf): void {
        [$jam, $host, $early, $heavy, $songs] = fourSongSet();

        $this->actingAs($host)->putJson(route('api.v1.set-songs.played', $songs[0]));
        $this->actingAs($host)->putJson(route('api.v1.set-songs.played', $songs[2]));

        $this->actingAs($host)->deleteJson(route('api.v1.tonight.clear-stage', $jam))
            ->assertOk()
            ->assertJsonPath('data.tonight.now', null)
            ->assertJsonPath('data.tonight.sets.0', ['set_id' => $early->id, 'state' => 'to_come', 'place' => 1]);
        expect($early->fresh()->played_at)->toBeNull()
            ->and($songs[2]->fresh()->played_at)->not->toBeNull();

        // Later, the band comes back for the songs they missed.
        $this->travel(20)->minutes();
        $this->actingAs($host)->postJson(route('api.v1.tonight.start-set', [$jam, $early]))->assertOk();
        expect($nowOf($jam, $host))->toBe($songs[1]->id);
        $this->actingAs($host)->putJson(route('api.v1.set-songs.played', $songs[1]));
        expect($nowOf($jam, $host))->toBe($songs[3]->id);
    });

    it('puts the set that was on back on stage as Undo for Put on now, with its ticks', function () use ($nowOf): void {
        [$jam, $host, $early, $heavy, $songs] = fourSongSet();
        $since = $jam->fresh()->on_stage_at;
        $this->actingAs($host)->putJson(route('api.v1.set-songs.played', $songs[0]));

        $this->travel(5)->minutes();
        $this->actingAs($host)->postJson(route('api.v1.tonight.on-now', [$jam, $heavy]))->assertJsonPath('data.tonight.now.set_id', $heavy->id);
        expect($early->fresh()->played_at)->not->toBeNull();

        $this->actingAs($host)->postJson(route('api.v1.tonight.back-on-stage', [$jam, $early]), ['since' => $since->toIso8601String()])
            ->assertJsonPath('data.tonight.now.set_id', $early->id);
        expect($nowOf($jam, $host))->toBe($songs[1]->id)
            ->and($early->fresh()->played_at)->toBeNull();
    });

    it("won't let a member who isn't on stage finish a set or put one back on", function (): void {
        ['jam' => $jam, 'early' => $early] = tonightJam();
        $member = User::factory()->create();

        $this->actingAs($member)->postJson(route('api.v1.tonight.finish-set', [$jam, $early]))->assertForbidden();
        $this->actingAs($member)->postJson(route('api.v1.tonight.back-on-stage', [$jam, $early]))->assertForbidden();
    });

    it("doesn't move the night for ticks on a set that isn't on stage", function () use ($nowOf): void {
        [$jam, $host, , $heavy, $songs] = fourSongSet();
        $heavySong = $heavy->setSongs()->first();

        $this->actingAs($host)->putJson(route('api.v1.set-songs.played', $heavySong))->assertOk();

        expect($nowOf($jam, $host))->toBe($songs[0]->id)
            ->and($heavy->fresh()->played_at)->toBeNull();
    });
});

it('calls a jam starting before 17:00 today, and any other tonight (agreed 2026-12-28)', function (?string $startTime, string $word): void {
    $jam = Jam::factory()->create(['start_time' => $startTime]);

    $this->actingAs(User::factory()->create())->getJson(route('api.v1.jams.show', $jam))
        ->assertJsonPath('data.day_word', $word);
})->with([
    'afternoon' => ['14:00', 'today'],
    'just before five' => ['16:59', 'today'],
    'five o’clock' => ['17:00', 'tonight'],
    'evening' => ['20:00', 'tonight'],
    'no start time' => [null, 'tonight'],
]);
