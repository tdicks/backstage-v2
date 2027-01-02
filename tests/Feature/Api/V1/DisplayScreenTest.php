<?php

use App\Enums\AttendanceStatus;
use App\Enums\JamStatus;
use App\Models\Attendance;
use App\Models\Display;
use App\Models\FreeJamPlayer;
use App\Models\Jam;
use App\Models\Part;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\Song;
use App\Models\Venue;
use Carbon\CarbonImmutable;

it('shows the logo on a day with no jam, to a screen that never signs in', function (): void {
    $display = Display::factory()->create();
    Jam::factory()->create(['display_id' => $display->id, 'starts_on' => today()->addWeek()]);

    $this->getJson(route('api.v1.screens.show', $display->code))
        ->assertOk()
        ->assertJsonPath('data.jam', null)
        ->assertJsonPath('data.logo_url', null);
});

it('says a reset or unknown address has moved', function (): void {
    $this->getJson(route('api.v1.screens.show', str_repeat('x', 32)))->assertNotFound();
});

it('shows the jam on its day: the sets still to come, who is on them and the parts still open', function (): void {
    $display = Display::factory()->create();
    $jam = Jam::factory()->create([
        'display_id' => $display->id,
        'name' => 'Friday jam',
        'starts_on' => today(),
        'start_time' => '19:30',
        'venue_id' => Venue::factory()->create(['name' => 'The Crown'])->id,
    ]);
    $sam = Person::factory()->create(['name' => 'Sam Reid']);
    $dee = Person::factory()->create(['name' => 'Dee Kaur']);
    $first = Set::factory()->for($jam)->create(['name' => 'Heavy hour', 'position' => 1, 'owner_person_id' => $sam->id]);
    $song = SetSong::factory()->for($first)->create();
    Slot::factory()->for($song)->forPart('drums')->takenBy($dee)->create();
    Slot::factory()->for($song)->forPart('vocals')->free()->create();
    $second = Set::factory()->for($jam)->notTakingNames()->create(['name' => 'Closed one', 'position' => 2, 'owner_person_id' => $dee->id]);
    Slot::factory()->for(SetSong::factory()->for($second))->forPart('bass')->free()->create();
    Set::factory()->for($jam)->played()->create(['name' => 'Done already', 'position' => 0]);

    $this->getJson(route('api.v1.screens.show', $display->code))
        ->assertOk()
        ->assertJsonPath('data.jam.name', 'Friday jam')
        ->assertJsonPath('data.jam.venue', 'The Crown')
        ->assertJsonPath('data.jam.start_time', '19:30')
        ->assertJsonPath('data.jam.open_parts', 1)
        ->assertJsonPath('data.jam.sets.0.name', 'Heavy hour')
        // No places: the order is the host's (user decision 2027-01-01).
        ->assertJsonMissingPath('data.jam.sets.0.place')
        ->assertJsonPath('data.jam.sets.0.people', ['Sam Reid', 'Dee Kaur'])
        ->assertJsonPath('data.jam.sets.0.open', 'vocals open')
        ->assertJsonPath('data.jam.sets.1.open', null)
        ->assertJsonCount(2, 'data.jam.sets')
        ->assertJson(fn ($json) => $json->where('data.jam.sign_up_qr', fn (string $qr): bool => str_starts_with($qr, 'data:image/svg+xml;base64,'))->etc());
});

/**
 * A live jam: Black Sabbath on stage with War Pigs played, Paranoid on now and Iron Man to come;
 * then Motown and Alestorm.
 *
 * @return array{jam: Jam, display: Display, sabbath: Set, motown: Set}
 */
function liveJamOnDisplay(): array
{
    $display = Display::factory()->create();
    $jam = Jam::factory()->create(['display_id' => $display->id, 'starts_on' => today(), 'status' => JamStatus::InSession]);
    $dee = Person::factory()->create(['name' => 'Dee Kaur']);
    $sabbath = Set::factory()->for($jam)->create(['name' => 'Black Sabbath', 'position' => 1, 'owner_person_id' => $dee->id]);
    $song = fn (Set $set, string $title, int $position) => SetSong::factory()->for($set)->for(Song::factory()->create(['title' => $title, 'artist' => 'Black Sabbath']))->create(['position' => $position]);
    $warPigs = $song($sabbath, 'War Pigs', 1);
    $warPigs->forceFill(['played_at' => now()])->save();
    $paranoid = $song($sabbath, 'Paranoid', 2);
    Slot::factory()->for($paranoid)->forPart('drums')->takenBy($dee)->create(['position' => 1]);
    Slot::factory()->for($paranoid)->forPart('vocals')->free()->create(['position' => 2]);
    $ironMan = $song($sabbath, 'Iron Man', 3);
    Slot::factory()->for($ironMan)->forPart('lead_guitar')->free()->create();
    $motown = Set::factory()->for($jam)->create(['name' => 'Motown', 'position' => 2, 'owner_person_id' => $dee->id]);
    $myGirl = $song($motown, 'My Girl', 1);
    $away = Person::factory()->create();
    Attendance::factory()->create(['jam_id' => $jam->id, 'person_id' => $away->id, 'status' => AttendanceStatus::NotComing]);
    Slot::factory()->for($myGirl)->forPart('keys')->takenBy($away)->create(['position' => 1]);
    Slot::factory()->for($myGirl)->forPart('vocals')->free()->create(['position' => 2]);
    $alestorm = Set::factory()->for($jam)->create(['name' => 'Alestorm', 'position' => 3, 'owner_person_id' => $dee->id]);
    $keelhauled = $song($alestorm, 'Keelhauled', 1);
    foreach (['bass', 'drums', 'vocals'] as $part) {
        Slot::factory()->for($keelhauled)->forPart($part)->free()->create();
    }
    $jam->forceFill(['on_stage_set_id' => $sabbath->id, 'on_stage_at' => now()->subMinute()])->save();

    return ['jam' => $jam, 'display' => $display, 'sabbath' => $sabbath, 'motown' => $motown];
}

it('puts the song on now at the top with who plays it, the sets after it, and songs to jump on', function (): void {
    ['display' => $display] = liveJamOnDisplay();

    $this->getJson(route('api.v1.screens.show', $display->code))
        ->assertOk()
        ->assertJsonPath('data.jam.stage.kind', 'song')
        ->assertJsonPath('data.jam.stage.label', 'Black Sabbath')
        ->assertJsonPath('data.jam.stage.title', 'Paranoid')
        ->assertJsonPath('data.jam.stage.progress', '2 of 3 in Black Sabbath')
        ->assertJsonPath('data.jam.stage.crew', [['part' => 'Drums', 'name' => 'Dee Kaur'], ['part' => 'Vocals', 'name' => null]])
        ->assertJsonPath('data.jam.sets.0.name', 'Motown')
        ->assertJsonPath('data.jam.sets.1.name', 'Alestorm')
        // Singles first (Iron Man), then pairs; a song missing three parts is left off.
        ->assertJsonPath('data.jam.jump_on', [
            ['parts' => ucfirst(mb_strtolower(Part::query()->where('key', 'lead_guitar')->value('name'))), 'song' => 'Iron Man', 'set' => 'Black Sabbath', 'when' => 'this set'],
            // Which set is next waits for the host (user decision 2027-01-01).
            ['parts' => 'Keys and vocals', 'song' => 'My Girl', 'set' => 'Motown', 'when' => null],
        ]);
});

it('says Between sets, not who is next, until the host starts a set (user decision 2027-01-01)', function (): void {
    ['jam' => $jam, 'display' => $display, 'sabbath' => $sabbath, 'motown' => $motown] = liveJamOnDisplay();
    $sabbath->forceFill(['played_at' => now()])->save();
    $jam->forceFill(['on_stage_set_id' => null])->save();

    $this->getJson(route('api.v1.screens.show', $display->code))
        ->assertJsonPath('data.jam.stage.kind', 'between')
        ->assertJsonPath('data.jam.stage.label', 'Between sets')
        ->assertJsonPath('data.jam.stage.title', 'Next set soon')
        ->assertJsonPath('data.jam.stage.people', [])
        ->assertJsonPath('data.jam.stage.progress', 'Black Sabbath done')
        ->assertJsonPath('data.jam.sets.*.name', ['Motown', 'Alestorm'])
        ->assertJsonMissingPath('data.jam.sets.0.place')
        ->assertJsonPath('data.jam.jump_on.0.when', null);

    // The sets still to come are in sheet order, whatever the running order says.
    $motown->forceFill(['running_order' => 9])->save();
    $this->getJson(route('api.v1.screens.show', $display->code))->assertJsonPath('data.jam.sets.*.name', ['Motown', 'Alestorm']);
});

it('shows a free jam on stage by its name, description and who’s playing, never its notes, and as a row among the sets tonight (user decision 2027-01-02)', function (): void {
    ['jam' => $jam, 'display' => $display, 'sabbath' => $sabbath] = liveJamOnDisplay();
    $sabbath->forceFill(['played_at' => now()])->save();
    $birthday = Set::factory()->for($jam)->freeJam()->create(['name' => 'Birthday band', 'description' => 'Happy 40th, Jo!', 'free_jam_notes' => 'Cake after', 'position' => 4]);
    FreeJamPlayer::factory()->for($birthday)->create(['person_id' => Person::factory()->create(['name' => 'Jo'])->id]);
    FreeJamPlayer::factory()->for($birthday)->writtenIn('Dave')->create(['position' => 2]);
    $later = Set::factory()->for($jam)->freeJam()->create(['position' => 5]);
    FreeJamPlayer::factory()->for($later)->writtenIn('Lee')->create();
    $jam->forceFill(['on_stage_set_id' => $birthday->id, 'on_stage_at' => now()])->save();

    $this->getJson(route('api.v1.screens.show', $display->code))
        ->assertJsonPath('data.jam.stage.kind', 'free_jam')
        ->assertJsonPath('data.jam.stage.label', 'Free jam')
        ->assertJsonPath('data.jam.stage.title', 'Birthday band')
        ->assertJsonPath('data.jam.stage.artist', 'Happy 40th, Jo!')
        ->assertJsonPath('data.jam.stage.people', ['Jo', 'Dave'])
        ->assertJsonPath('data.jam.stage.progress', null)
        ->assertJsonPath('data.jam.sets.*.name', ['Motown', 'Alestorm', 'Free jam'])
        ->assertJsonPath('data.jam.sets.2.people', ['Lee'])
        ->assertJsonPath('data.jam.sets.2.open', null);
});

it('says every set has played once nothing is left', function (): void {
    ['jam' => $jam, 'display' => $display] = liveJamOnDisplay();
    $jam->sets()->update(['played_at' => now()]);
    $jam->forceFill(['on_stage_set_id' => null])->save();

    $this->getJson(route('api.v1.screens.show', $display->code))
        ->assertJsonPath('data.jam.stage', null)
        ->assertJsonPath('data.jam.sets', []);
});

it("gives the venue's last orders as a moment to count down to, the next morning when it's after midnight", function (): void {
    $display = Display::factory()->create();
    $jam = Jam::factory()->create([
        'display_id' => $display->id,
        'starts_on' => today(),
        'start_time' => '19:30',
        'venue_id' => Venue::factory()->create(['last_orders_at' => '23:00'])->id,
    ]);
    $day = $jam->starts_on->toDateString();
    $zone = (string) config('app.jam_timezone');

    $this->getJson(route('api.v1.screens.show', $display->code))
        ->assertJsonPath('data.jam.last_orders.time', '23:00')
        ->assertJsonPath('data.jam.last_orders.at', CarbonImmutable::parse("{$day} 23:00", $zone)->toIso8601String());

    $jam->venue->update(['last_orders_at' => '00:30']);

    $this->getJson(route('api.v1.screens.show', $display->code))
        ->assertJsonPath('data.jam.last_orders.at', CarbonImmutable::parse("{$day} 00:30", $zone)->addDay()->toIso8601String());

    $jam->venue->update(['last_orders_at' => null]);

    $this->getJson(route('api.v1.screens.show', $display->code))->assertJsonPath('data.jam.last_orders', null);
});
