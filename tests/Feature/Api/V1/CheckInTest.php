<?php

use App\Enums\AttendanceStatus;
use App\Enums\JamStatus;
use App\Models\Attendance;
use App\Models\Jam;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\User;
use Carbon\CarbonImmutable;

/** A jam on Friday 8 January 2027 at 20:00, with the clock at the given time that evening. */
function fridayAt(string $time, array $jam = []): Jam
{
    test()->travelTo(CarbonImmutable::parse("2027-01-08 {$time}", 'Europe/London'));

    return Jam::factory()->create(['starts_on' => '2027-01-08', 'start_time' => '20:00', ...$jam]);
}

function hereMember(string $name): User
{
    $user = User::factory()->create();
    $user->person->update(['name' => $name]);

    return $user;
}

describe('when checking in opens', function (): void {
    it('opens an hour before the start', function (): void {
        $jam = fridayAt('18:59');
        $sam = hereMember('Sam');

        $this->actingAs($sam)->getJson(route('api.v1.jams.show', $jam))
            ->assertJsonPath('data.abilities.check_in', false)
            ->assertJsonPath('data.door', null);
        $this->actingAs($sam)->putJson(route('api.v1.jams.here.store', [$jam, $sam->person]))->assertForbidden();

        $this->travelTo(CarbonImmutable::parse('2027-01-08 19:00', 'Europe/London'));
        $this->actingAs($sam)->getJson(route('api.v1.jams.show', $jam))
            ->assertJsonPath('data.abilities.check_in', true)
            ->assertJsonPath('data.door', ['here' => [], 'going' => []]);
    });

    it('opens at 18:00 for a jam with no start time, and any time once it has been started', function (): void {
        $jam = fridayAt('18:00', ['start_time' => null]);
        $sam = hereMember('Sam');

        $this->actingAs($sam)->getJson(route('api.v1.jams.show', $jam))->assertJsonPath('data.abilities.check_in', true);

        $early = fridayAt('17:00', ['status' => JamStatus::InSession]);
        $this->actingAs($sam)->getJson(route('api.v1.jams.show', $early))->assertJsonPath('data.abilities.check_in', true);
    });

    it('closes once the jam has finished', function (): void {
        $jam = fridayAt('23:30', ['status' => JamStatus::Finished]);
        $sam = hereMember('Sam');

        $this->actingAs($sam)->putJson(route('api.v1.jams.here.store', [$jam, $sam->person]))->assertForbidden();
    });
});

describe("I'm here", function (): void {
    it('checks you in, counts as going, and shows you in who is here', function (): void {
        $jam = fridayAt('19:46');
        $sam = hereMember('Sam');
        Attendance::factory()->notComing()->create(['jam_id' => $jam->id, 'person_id' => $sam->person->id]);
        $marcus = hereMember('Marcus');
        Attendance::factory()->create(['jam_id' => $jam->id, 'person_id' => $marcus->person->id]);
        $priya = hereMember('Priya');
        Attendance::factory()->checkedIn()->create(['jam_id' => $jam->id, 'person_id' => $priya->person->id]);
        Attendance::factory()->notComing()->create(['jam_id' => $jam->id, 'person_id' => hereMember('Dev')->person->id]);

        $this->actingAs($sam)->putJson(route('api.v1.jams.here.you.store', $jam))
            ->assertOk()
            ->assertJsonPath('data.your_attendance', 'coming')
            ->assertJsonPath('data.your_check_in', '19:46')
            ->assertJsonPath('data.door.here.*.person.name', ['Sam', 'Priya'])
            ->assertJsonPath('data.door.here.0.person.kind', 'you')
            ->assertJsonPath('data.door.here.0.at', '19:46')
            ->assertJsonPath('data.door.going.*.name', ['Marcus']);

        $attendance = Attendance::query()->where('person_id', $sam->person->id)->sole();
        expect($attendance->status)->toBe(AttendanceStatus::Coming)
            ->and($attendance->checked_in_at)->not->toBeNull();
    });

    it('keeps the first check-in time if you tap again', function (): void {
        $jam = fridayAt('19:46');
        $sam = hereMember('Sam');
        $this->actingAs($sam)->putJson(route('api.v1.jams.here.store', [$jam, $sam->person]));

        $this->travelTo(CarbonImmutable::parse('2027-01-08 20:30', 'Europe/London'));
        $this->actingAs($sam)->putJson(route('api.v1.jams.here.store', [$jam, $sam->person]))->assertJsonPath('data.your_check_in', '19:46');
    });

    it('takes the check-in off for "Not here", still going', function (): void {
        $jam = fridayAt('19:46');
        $sam = hereMember('Sam');
        Attendance::factory()->checkedIn()->create(['jam_id' => $jam->id, 'person_id' => $sam->person->id]);

        $this->actingAs($sam)->deleteJson(route('api.v1.jams.here.you.destroy', $jam))
            ->assertOk()
            ->assertJsonPath('data.your_check_in', null)
            ->assertJsonPath('data.your_attendance', 'coming')
            ->assertJsonPath('data.door.going.*.name', ['Sam']);
    });

    it('shows on the sheet who on a part is here', function (): void {
        $jam = fridayAt('20:30', ['status' => JamStatus::InSession]);
        $jo = hereMember('Jo');
        $tasha = hereMember('Tasha');
        Attendance::factory()->checkedIn()->create(['jam_id' => $jam->id, 'person_id' => $jo->person->id]);
        $song = SetSong::factory()->for(Set::factory()->for($jam))->create();
        Slot::factory()->for($song)->forPart('drums')->takenBy($jo->person)->create(['position' => 1]);
        Slot::factory()->for($song)->forPart('bass')->takenBy($tasha->person)->create(['position' => 2]);

        $this->actingAs(hereMember('Sam'))->getJson(route('api.v1.jams.show', $jam))
            ->assertJsonPath('data.sets.0.songs.0.slots.*.person.is_here', [true, false]);
    });

    it('says on the jams list and Home whether you can check in and whether you have', function (): void {
        $jam = fridayAt('19:30');
        $sam = hereMember('Sam');
        Attendance::factory()->checkedIn()->create(['jam_id' => $jam->id, 'person_id' => $sam->person->id]);

        $this->actingAs($sam)->getJson(route('api.v1.jams.index'))
            ->assertJsonPath('data.0.can_check_in', true)
            ->assertJsonPath('data.0.is_here', true);
        $this->actingAs($sam)->getJson(route('api.v1.home'))
            ->assertJsonPath('data.next_jam.can_check_in', true)
            ->assertJsonPath('data.next_jam.is_here', true);
    });
});

describe('checking someone else in', function (): void {
    it('lets the host and admins check people in and out, but nobody else', function (): void {
        $host = hereMember('Lee');
        $jam = fridayAt('20:10', ['host_person_id' => $host->person->id]);
        $jo = hereMember('Jo');

        $this->actingAs(hereMember('Sam'))->putJson(route('api.v1.jams.here.store', [$jam, $jo->person]))->assertForbidden();
        $this->actingAs(hereMember('Sam'))->getJson(route('api.v1.jams.show', $jam))->assertJsonPath('data.abilities.check_in_others', false);

        $this->actingAs($host)->putJson(route('api.v1.jams.here.store', [$jam, $jo->person]))
            ->assertOk()
            ->assertJsonPath('data.abilities.check_in_others', true)
            ->assertJsonPath('data.door.here.*.person.name', ['Jo']);
        $this->actingAs(User::factory()->admin()->create())->deleteJson(route('api.v1.jams.here.destroy', [$jam, $jo->person]))
            ->assertJsonPath('data.door.here', []);
    });

    it('writes in a guest at the door, and reuses the same guest on this jam', function (): void {
        $host = hereMember('Lee');
        $jam = fridayAt('20:10', ['host_person_id' => $host->person->id]);

        $first = $this->actingAs($host)->postJson(route('api.v1.jams.here.guest', $jam), ['name' => 'Big Steve'])
            ->assertOk()
            ->assertJsonPath('data.door.here.0.person.kind', 'guest')
            ->json('meta.person_id');
        $this->actingAs($host)->deleteJson(route('api.v1.jams.here.destroy', [$jam, $first]));
        $this->actingAs($host)->postJson(route('api.v1.jams.here.guest', $jam), ['name' => 'big steve'])->assertJsonPath('meta.person_id', $first);

        expect(Person::query()->guests()->count())->toBe(1);
    });

    it('lets any member write in a guest once check-in opens, and remembers who did (agreed 2026-12-27)', function (): void {
        $sam = hereMember('Sam');
        $jam = fridayAt('18:50');

        $this->actingAs($sam)->getJson(route('api.v1.jams.show', $jam))->assertJsonPath('data.abilities.write_in_guest', false);
        $this->actingAs($sam)->postJson(route('api.v1.jams.here.guest', $jam), ['name' => 'Alex Rivera'])->assertForbidden();

        $this->travelTo(CarbonImmutable::parse('2027-01-08 20:15', 'Europe/London'));
        $this->actingAs($sam)->getJson(route('api.v1.jams.show', $jam))
            ->assertJsonPath('data.abilities.write_in_guest', true)
            ->assertJsonPath('data.abilities.check_in_others', false);
        $alex = $this->actingAs($sam)->postJson(route('api.v1.jams.here.guest', $jam), ['name' => 'Alex Rivera'])
            ->assertOk()
            ->assertJsonPath('data.door.here.0.person.name', 'Alex Rivera')
            ->json('meta.person_id');

        expect(Attendance::query()->where('person_id', $alex)->value('written_in_by_person_id'))->toBe($sam->person->id);
    });

    it('lets whoever wrote a guest in take it back, but not check other members or guests in or out', function (): void {
        $sam = hereMember('Sam');
        $kim = hereMember('Kim');
        $jam = fridayAt('20:15');
        $alex = $this->actingAs($sam)->postJson(route('api.v1.jams.here.guest', $jam), ['name' => 'Alex Rivera'])->json('meta.person_id');
        $dee = $this->actingAs($kim)->postJson(route('api.v1.jams.here.guest', $jam), ['name' => 'Dee'])->json('meta.person_id');

        // Undo: Sam takes Alex back off who's here, and can put them back.
        $this->actingAs($sam)->deleteJson(route('api.v1.jams.here.destroy', [$jam, $alex]))->assertOk();
        $this->actingAs($sam)->putJson(route('api.v1.jams.here.store', [$jam, $alex]))->assertOk();
        // Not someone else's guest, and not another member.
        $this->actingAs($sam)->deleteJson(route('api.v1.jams.here.destroy', [$jam, $dee]))->assertForbidden();
        $this->actingAs($sam)->putJson(route('api.v1.jams.here.store', [$jam, $kim->person]))->assertForbidden();
    });

    it('shows the host who wrote a guest in on the guest\'s card, while the jam is on', function (): void {
        $host = hereMember('Lee');
        $sam = hereMember('Sam');
        $jam = fridayAt('20:15', ['host_person_id' => $host->person->id, 'status' => JamStatus::InSession]);
        $alex = $this->actingAs($sam)->postJson(route('api.v1.jams.here.guest', $jam), ['name' => 'Alex Rivera'])->json('meta.person_id');

        $this->actingAs($host)->getJson(route('api.v1.people.show', $alex))
            ->assertJsonPath('data.tonight', ['jam' => $jam->name, 'since' => '20:15', 'written_in_by' => 'Sam']);
        $this->actingAs($sam)->getJson(route('api.v1.people.show', $alex))->assertJsonPath('data.tonight', null);

        // Someone who checked themselves in has no "written in by".
        $this->actingAs($sam)->putJson(route('api.v1.jams.here.you.store', $jam))->assertOk();
        $this->actingAs($host)->getJson(route('api.v1.people.show', $sam->person))
            ->assertJsonPath('data.tonight.written_in_by', null);

        $jam->update(['status' => JamStatus::Finished]);
        $this->actingAs($host)->getJson(route('api.v1.people.show', $alex))->assertJsonPath('data.tonight', null);
    });

    it("won't check in a former member", function (): void {
        $jam = fridayAt('20:10');

        $this->actingAs(User::factory()->admin()->create())
            ->putJson(route('api.v1.jams.here.store', [$jam, Person::factory()->anonymised()->create()]))
            ->assertUnprocessable();
    });
});
