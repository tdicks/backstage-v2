<?php

use App\Enums\AttendanceStatus;
use App\Enums\JamStatus;
use App\Models\Attendance;
use App\Models\Jam;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\Song;
use App\Models\User;
use Carbon\CarbonImmutable;

/**
 * Next week's jam, 8pm to 10pm, hosted by Hannah. Jo's set: two 4-minute songs, Jo moving from bass
 * to lead guitar with Sam on drums throughout. Priya's: one song of unknown length, Kim on drums.
 * Alex's: Alex hasn't said whether they're going.
 *
 * @return array{jam: Jam, host: User, jos: Set, priyas: Set, alexs: Set}
 */
function timedJam(): array
{
    $host = User::factory()->create();
    $jam = Jam::factory()->create(['starts_on' => now()->addWeek()->toDateString(), 'start_time' => '20:00', 'end_time' => '22:00']);
    $jam->forceFill(['host_person_id' => $host->person->id])->save();
    [$jo, $sam, $priya, $kim, $alex] = collect(['Jo', 'Sam', 'Priya', 'Kim', 'Alex'])->map(fn (string $name): Person => Person::factory()->create(['name' => $name]))->all();
    foreach ([$jo, $priya, $kim] as $person) {
        Attendance::factory()->for($jam)->for($person)->create(['status' => AttendanceStatus::Coming]);
    }

    $jos = Set::factory()->for($jam)->create(['position' => 1, 'owner_person_id' => $jo->id]);
    foreach (['bass', 'lead_guitar'] as $position => $part) {
        $song = SetSong::factory()->for($jos)->create(['position' => $position + 1, 'song_id' => Song::factory()->create(['duration_seconds' => 240])->id]);
        Slot::factory()->for($song)->forPart($part)->create(['person_id' => $jo->id]);
        Slot::factory()->for($song)->forPart('drums')->create(['person_id' => $sam->id]);
    }

    $priyas = Set::factory()->for($jam)->create(['position' => 2, 'owner_person_id' => $priya->id, 'aimed_at' => '20:00']);
    $song = SetSong::factory()->for($priyas)->create(['position' => 1, 'song_id' => Song::factory()->create(['duration_seconds' => null])->id]);
    Slot::factory()->for($song)->forPart('drums')->create(['person_id' => $kim->id]);

    $alexs = Set::factory()->for($jam)->create(['position' => 3, 'owner_person_id' => $alex->id]);
    SetSong::factory()->for($alexs)->create(['position' => 1]);

    return compact('jam', 'host', 'jos', 'priyas', 'alexs');
}

it('estimates each set from song lengths and lineup changes, rounded up to 5 minutes', function (): void {
    ['jam' => $jam, 'host' => $host, 'jos' => $jos, 'priyas' => $priyas, 'alexs' => $alexs] = timedJam();

    $timings = $this->actingAs($host)->getJson(route('api.v1.jams.show', $jam))->assertOk()->json('data.timings');

    // Jo: 4 min, then bass off (1 min) and guitar on (2 min) at once (2½ min), then 4 min: 10½, shown as 15.
    expect($timings['sets'][0])->toMatchArray([
        'set_id' => $jos->id, 'starts_at' => '20:00', 'minutes' => 15, 'lineup_changes' => 1,
        'is_owner_present' => true, 'here' => 1, 'of' => 2, 'counts' => 'going',
        'waiting' => [['name' => 'Sam', 'arriving_at' => null]],
    ]);
    // Changeover: Sam off and Kim on the drums (1 + 3 min) with Jo's guitar off: 4½ min, so 20:15, 15 late on its aim.
    expect($timings['sets'][1])->toMatchArray([
        'set_id' => $priyas->id, 'starts_at' => '20:15', 'minutes' => 5, 'lineup_changes' => 0,
        'aimed_at' => '20:00', 'minutes_off_aim' => 15, 'here' => 2, 'of' => 2, 'waiting' => [],
    ]);
    // Each song's own start too, for "you're on bass · about 20:10".
    expect(collect($timings['sets'][0]['songs'])->pluck('starts_at')->all())->toBe(['20:00', '20:10']);
    expect($timings['sets'][0]['open_parts'])->toBe(0);
    // Alex hasn't said: the benefit of the doubt, so the set keeps a time (agreed 2026-12-28).
    expect($timings['sets'][2])->toMatchArray(['set_id' => $alexs->id, 'starts_at' => '20:25', 'is_owner_present' => false, 'owner' => 'expected']);
    expect($timings)->toMatchArray(['finishes_at' => '20:25', 'spare_minutes' => 95]);
});

it('gives a free jam its length, or what is left of it on stage, and the set after it sets up from empty (user decision 2027-01-02)', function (): void {
    ['jam' => $jam, 'host' => $host, 'jos' => $jos, 'priyas' => $priyas] = timedJam();
    $priyas->forceFill(['aimed_at' => null])->save();
    $freeJam = Set::factory()->for($jam)->freeJam(20)->create(['position' => 0]);

    $timings = $this->actingAs($host)->getJson(route('api.v1.jams.show', $jam))->json('data.timings');

    expect($timings['sets'][0])->toMatchArray(['set_id' => $freeJam->id, 'starts_at' => '20:00', 'minutes' => 20, 'is_owner_present' => true, 'here' => 0, 'of' => 0, 'songs' => []]);
    // Jo's set sets up from empty after it: bass and drums on at once (3½ min), so 20:23½, shown as 20:25.
    expect($timings['sets'][1])->toMatchArray(['set_id' => $jos->id, 'starts_at' => '20:25']);

    // On stage since 20:12, so at 20:30 it has 2 minutes left: Jo's set at 20:35½, shown as 20:40.
    $this->travelTo(CarbonImmutable::parse($jam->starts_on->toDateString().' 20:30', (string) config('app.jam_timezone')));
    $jam->forceFill(['status' => JamStatus::InSession, 'on_stage_set_id' => $freeJam->id, 'on_stage_at' => now()->subMinutes(18)])->save();
    $freeJam->forceFill(['started_at' => now()->subMinutes(18)])->save();

    $this->actingAs($host)->getJson(route('api.v1.jams.show', $jam))
        ->assertJsonPath('data.timings.sets.0.set_id', $freeJam->id)
        ->assertJsonPath('data.timings.sets.1.starts_at', '20:40');
});

it('counts no lineup change for one person on one part across songs, open parts or not', function (): void {
    $jam = Jam::factory()->create(['starts_on' => now()->addWeek()->toDateString(), 'start_time' => '20:00']);
    $tom = Person::factory()->create();
    Attendance::factory()->for($jam)->for($tom)->create(['status' => AttendanceStatus::Coming]);
    $set = Set::factory()->for($jam)->create(['owner_person_id' => $tom->id]);
    foreach (range(1, 3) as $position) {
        $song = SetSong::factory()->for($set)->create(['position' => $position, 'song_id' => Song::factory()->create(['duration_seconds' => 240])->id]);
        Slot::factory()->for($song)->forPart('vocals')->create(['person_id' => $tom->id]);
        Slot::factory()->for($song)->forPart('drums')->create(['person_id' => null]);
        Slot::factory()->for($song)->forPart('bass')->create(['person_id' => null]);
    }

    $timing = $this->actingAs(User::factory()->create())->getJson(route('api.v1.jams.show', $jam))->json('data.timings.sets.0');

    expect($timing)->lineup_changes->toBe(0)->minutes->toBe(15)->open_parts->toBe(6);
});

it('tells members the times but not who is missing', function (): void {
    ['jam' => $jam] = timedJam();

    $this->actingAs(User::factory()->create())->getJson(route('api.v1.jams.show', $jam))
        ->assertJsonPath('data.timings.sets.0.starts_at', '20:00')
        ->assertJsonPath('data.timings.sets.0.waiting', null)
        ->assertJsonPath('data.abilities.aim', false);
});

it('lets the host or an admin aim a set at a time, and stop aiming it', function (): void {
    ['jam' => $jam, 'host' => $host, 'jos' => $jos] = timedJam();

    $this->actingAs(User::factory()->create())->putJson(route('api.v1.tonight.aim', [$jam, $jos]), ['aimed_at' => '21:00'])
        ->assertForbidden()
        ->assertJsonPath('message', 'Only the host or an admin can aim a set at a time.');
    $this->actingAs($host)->putJson(route('api.v1.tonight.aim', [$jam, $jos]), ['aimed_at' => '21:00'])
        ->assertOk()
        ->assertJsonPath('data.timings.sets.0.aimed_at', '21:00')
        // An aim is a time not to start before (agreed 2026-12-25), so Jo's set waits for 21:00.
        ->assertJsonPath('data.timings.sets.0.starts_at', '21:00')
        ->assertJsonPath('data.timings.sets.0.minutes_off_aim', 0);
    $this->actingAs(User::factory()->admin()->create())->putJson(route('api.v1.tonight.aim', [$jam, $jos]), ['aimed_at' => null])
        ->assertOk()
        ->assertJsonPath('data.timings.sets.0.aimed_at', null);
    $this->actingAs($host)->putJson(route('api.v1.tonight.aim', [$jam, $jos]), ['aimed_at' => '9pm'])->assertUnprocessable();
});

it('holds a set to its aim and counts the sets after it on from there (agreed 2026-12-25)', function (): void {
    ['jam' => $jam, 'host' => $host, 'jos' => $jos] = timedJam();
    $jos->forceFill(['aimed_at' => '21:00'])->save();

    $timings = $this->actingAs($host)->getJson(route('api.v1.jams.show', $jam))->json('data.timings');

    // Jo's would start at 20:00 but waits for its aim; it takes 10½ minutes, then 4½ to change over.
    expect($timings['sets'][0])->toMatchArray(['starts_at' => '21:00', 'minutes_off_aim' => 0]);
    expect(collect($timings['sets'][0]['songs'])->pluck('starts_at')->all())->toBe(['21:00', '21:10']);
    expect($timings['sets'][1])->toMatchArray(['starts_at' => '21:15', 'aimed_at' => '20:00', 'minutes_off_aim' => 75]);
    // Alex's set counts too, given the benefit of the doubt.
    expect($timings['finishes_at'])->toBe('21:25');
});

it('counts from now once the jam is on, and only counts people who are here', function (): void {
    ['jam' => $jam, 'host' => $host, 'jos' => $jos, 'priyas' => $priyas, 'alexs' => $alexs] = timedJam();
    $this->travelTo(CarbonImmutable::parse($jam->starts_on->toDateString().' 21:02', (string) config('app.jam_timezone')));
    $jam->forceFill(['status' => JamStatus::InSession, 'on_stage_set_id' => $jos->id])->save();
    $jos->setSongs()->first()->forceFill(['played_at' => now()->subMinute()])->save();
    Attendance::query()->whereIn('person_id', [$jos->owner_person_id, $priyas->owner_person_id])->update(['checked_in_at' => now()]);

    $timings = $this->actingAs($host)->getJson(route('api.v1.jams.show', $jam))->json('data.timings');

    // Jo's guitar song, on now, began a minute ago: 3 minutes left, then the changeover, so Priya's starts about 21:09:30.
    expect($timings['sets'][0])->toMatchArray(['set_id' => $jos->id, 'counts' => 'here', 'here' => 1, 'of' => 2]);
    expect($timings['sets'][1])->toMatchArray(['set_id' => $priyas->id, 'starts_at' => '21:10', 'is_owner_present' => true, 'here' => 1, 'of' => 2]);
    // Alex isn't here yet: the set keeps its time in case they turn up (agreed 2026-12-28).
    expect($timings['sets'][2])->toMatchArray(['set_id' => $alexs->id, 'starts_at' => '21:15', 'is_owner_present' => false, 'owner' => 'expected']);
});

it('gives no time to a set whose owner said they aren\'t going, and counts on without it (agreed 2026-12-28)', function (): void {
    ['jam' => $jam, 'host' => $host, 'priyas' => $priyas, 'alexs' => $alexs] = timedJam();
    Attendance::query()->where('jam_id', $jam->id)->where('person_id', $priyas->owner_person_id)->update(['status' => AttendanceStatus::NotComing]);
    $alexs->forceFill(['position' => 2])->save();
    $priyas->forceFill(['position' => 3])->save();

    $timings = $this->actingAs($host)->getJson(route('api.v1.jams.show', $jam))->json('data.timings');
    $bySet = collect($timings['sets'])->keyBy('set_id');

    expect($bySet[$priyas->id])->toMatchArray(['starts_at' => null, 'minutes' => 0, 'owner' => 'not_going'])
        ->and($bySet[$alexs->id])->toMatchArray(['owner' => 'expected'])
        ->and($bySet[$alexs->id]['starts_at'])->not->toBeNull();
});
