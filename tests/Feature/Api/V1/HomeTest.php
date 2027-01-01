<?php

use App\Enums\AttendanceStatus;
use App\Enums\NoticeType;
use App\Models\Attendance;
use App\Models\Capability;
use App\Models\Jam;
use App\Models\Notice;
use App\Models\Part;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\SlotAsk;
use App\Models\Song;
use App\Models\SwapAsk;
use App\Models\User;

function homeMember(string $name, array $plays = []): User
{
    $user = User::factory()->create();
    $user->person->update(['name' => $name]);
    $user->person->parts()->sync(Part::query()->whereIn('key', $plays)->pluck('id'));

    return $user;
}

/** A song on a set, in a jam. */
function songOnSet(Set $set, string $title, int $position = 1): SetSong
{
    return SetSong::factory()->for($set)->for(Song::factory()->create(['title' => $title]))->create(['position' => $position]);
}

describe('needs you', function (): void {
    it('lists asks for your part and asks to play, oldest first, and nothing you asked yourself', function (): void {
        $jo = homeMember('Jo');
        $sam = homeMember('Sam');
        $priya = homeMember('Priya');
        $set = Set::factory()->for(Jam::factory()->create(['name' => 'Friday jam']))->create(['owner_person_id' => $priya->person->id, 'name' => "Priya's set"]);
        $bass = Slot::factory()->for(songOnSet($set, 'Valerie'))->forPart('bass')->takenBy($jo->person)->create();
        $keys = Slot::factory()->for(songOnSet($set, 'Superstition', 2))->forPart('keys')->free()->create();
        $drums = Slot::factory()->for($keys->setSong)->forPart('drums')->takenBy($sam->person)->create(['position' => 2]);
        $swap = SwapAsk::factory()->for($bass)->create(['person_id' => $sam->person->id, 'created_at' => now()->subHour()]);
        $ask = SlotAsk::factory()->for($keys)->create(['person_id' => $jo->person->id]);
        SwapAsk::factory()->for($drums)->create(['person_id' => $jo->person->id]);
        SwapAsk::factory()->for($bass)->withdrawn()->create(['person_id' => homeMember('Ana')->person->id]);

        $this->actingAs($jo)->getJson(route('api.v1.home'))
            ->assertOk()
            ->assertJsonPath('data.needs_you', [
                ['kind' => 'swap-ask', 'id' => $swap->id, 'slot_id' => $bass->id, 'version' => $bass->fresh()->version, 'is_still_free' => false, 'from' => 'Sam', 'part' => 'Bass', 'song' => 'Valerie', 'set_id' => $set->id, 'set' => "Priya's set", 'jam_id' => $set->jam_id, 'jam' => 'Friday jam', 'would_free' => null],
                ['kind' => 'slot-ask', 'id' => $ask->id, 'slot_id' => $keys->id, 'version' => $keys->fresh()->version, 'is_still_free' => false, 'from' => 'Priya', 'part' => 'Keys', 'song' => 'Superstition', 'set_id' => $set->id, 'set' => "Priya's set", 'jam_id' => $set->jam_id, 'jam' => 'Friday jam', 'would_free' => null],
            ]);
    });

    it('drops an ask once it is answered, or the set has been played', function (): void {
        $jo = homeMember('Jo');
        $set = Set::factory()->create();
        $bass = Slot::factory()->for(songOnSet($set, 'Valerie'))->forPart('bass')->takenBy($jo->person)->create();
        $swap = SwapAsk::factory()->for($bass)->create();

        $this->actingAs($jo)->postJson(route('api.v1.swap-asks.decline', $swap))->assertOk();
        $this->actingAs($jo)->getJson(route('api.v1.home'))->assertJsonPath('data.needs_you', []);

        SwapAsk::factory()->for($bass)->create();
        $set->forceFill(['played_at' => now()])->save();
        $this->actingAs($jo)->getJson(route('api.v1.home'))->assertJsonPath('data.needs_you', []);
    });
});

describe('your next jam', function (): void {
    it('shows the next jam you are going to, with your parts in running order', function (): void {
        $jo = homeMember('Jo');
        Jam::factory()->create(['starts_on' => now()->addDay()->toDateString(), 'name' => 'Not yours']);
        $jam = Jam::factory()->create(['starts_on' => now()->addDays(3)->toDateString(), 'name' => 'Friday jam']);
        Jam::factory()->create(['starts_on' => now()->subDay()->toDateString()]);
        Attendance::factory()->for($jam)->for($jo->person)->create(['status' => AttendanceStatus::Coming]);
        $yours = Set::factory()->for($jam)->create(['owner_person_id' => $jo->person->id, 'name' => 'Your set', 'position' => 2]);
        $priyas = Set::factory()->for($jam)->create(['name' => "Priya's set", 'position' => 1]);
        Slot::factory()->for(songOnSet($yours, 'Black Dog'))->forPart('lead_guitar')->takenBy($jo->person)->create();
        Slot::factory()->for(songOnSet($priyas, 'Valerie'))->forPart('bass')->takenBy($jo->person)->create();
        Slot::factory()->for(songOnSet($priyas, 'Valerie'))->forPart('drums')->free()->create();

        $this->actingAs($jo)->getJson(route('api.v1.home'))
            ->assertJsonPath('data.next_jam.name', 'Friday jam')
            ->assertJsonPath('data.next_jam.your_attendance', 'coming')
            ->assertJsonPath('data.next_jam.your_song_count', 2)
            ->assertJsonPath('data.your_parts.*.song', ['Valerie', 'Black Dog'])
            ->assertJsonPath('data.your_parts.*.is_your_set', [false, true]);
    });

    it('says how many are going to your next jam, with the others A–Z', function (): void {
        $jo = homeMember('Jo');
        $jam = Jam::factory()->create(['starts_on' => now()->addDays(3)->toDateString()]);
        Attendance::factory()->for($jam)->for($jo->person)->create(['status' => AttendanceStatus::Coming]);
        Attendance::factory()->for($jam)->for(homeMember('Priya')->person)->create(['status' => AttendanceStatus::Coming]);
        Attendance::factory()->for($jam)->for(homeMember('Ana')->person)->create(['status' => AttendanceStatus::Coming]);
        Attendance::factory()->for($jam)->for(homeMember('Lee')->person)->notComing()->create();

        $this->actingAs($jo)->getJson(route('api.v1.home'))
            ->assertJsonPath('data.next_jam.going.count', 3)
            ->assertJsonPath('data.next_jam.going.people.*.person.name', ['Ana', 'Priya']);
    });

    it("falls back to the next jam on the sheet you haven't said no to", function (): void {
        $jo = homeMember('Jo');
        $skipping = Jam::factory()->create(['starts_on' => now()->addDay()->toDateString()]);
        Attendance::factory()->for($skipping)->for($jo->person)->notComing()->create();
        Jam::factory()->create(['starts_on' => now()->addDays(8)->toDateString(), 'name' => 'Next week']);

        $this->actingAs($jo)->getJson(route('api.v1.home'))
            ->assertJsonPath('data.next_jam.name', 'Next week')
            ->assertJsonPath('data.your_parts', []);
    });
});

describe('gaps you could fill', function (): void {
    it('lists open parts you play that you could sign up for, soonest first', function (): void {
        $jo = homeMember('Jo', ['bass']);
        $soon = Jam::factory()->create(['starts_on' => now()->addDay()->toDateString()]);
        $later = Jam::factory()->create(['starts_on' => now()->addWeek()->toDateString()]);
        $skipping = Jam::factory()->create(['starts_on' => now()->addDays(2)->toDateString()]);
        Attendance::factory()->for($skipping)->for($jo->person)->notComing()->create();

        $wanted = Slot::factory()->for(songOnSet(Set::factory()->for($later)->create(), 'Hey Ya!'))->forPart('bass')->free()->create();
        $first = Slot::factory()->for(songOnSet(Set::factory()->for($soon)->create(['name' => "Priya's set"]), 'Superstition'))->forPart('bass')->free()->create();
        Slot::factory()->for(songOnSet(Set::factory()->for($soon)->create(), 'Drums only'))->forPart('drums')->free()->create();
        Slot::factory()->for(songOnSet(Set::factory()->for($skipping)->create(), 'Not going'))->forPart('bass')->free()->create();
        Slot::factory()->for(songOnSet(Set::factory()->for($soon)->notTakingNames()->create(), 'Closed'))->forPart('bass')->free()->create();
        $held = Slot::factory()->for(songOnSet(Set::factory()->for($soon)->create(), 'Held'))->forPart('bass')->free()->create();
        SlotAsk::factory()->for($held)->create();
        Slot::factory()->for(songOnSet(Set::factory()->for($soon)->create(), 'Taken'))->forPart('bass')->takenBy(homeMember('Ana')->person)->create();

        $this->actingAs($jo)->getJson(route('api.v1.home'))
            ->assertJsonPath('data.gaps.total', 2)
            ->assertJsonPath('data.gaps.sets.*.name', ["Priya's set", $wanted->setSong->set->name])
            ->assertJsonPath('data.gaps.sets.0.songs.0.title', 'Superstition')
            ->assertJsonPath('data.gaps.sets.0.songs.0.open.0.slot_id', $first->id);
    });

    it('puts what suits you first, with one line saying why under each song (agreed 2026-12-30)', function (): void {
        $jo = homeMember('Jo', ['keys']);
        $next = Jam::factory()->create(['starts_on' => now()->addDay()->toDateString()]);
        $later = Jam::factory()->create(['starts_on' => now()->addWeek()->toDateString()]);
        $soon = Set::factory()->for($next)->create(['name' => 'Soon']);
        Slot::factory()->for(songOnSet($soon, 'Hey Ya!'))->forPart('keys')->free()->create();
        $yours = Set::factory()->for($later)->create(['name' => 'Funk o’clock']);
        Slot::factory()->for(songOnSet($yours, 'Le Freak'))->forPart('keys')->free()->create();
        $known = songOnSet($yours, 'Superstition', 2);
        Slot::factory()->for($known)->forPart('keys')->free()->create();
        Capability::factory()->for($jo->person)->for($known->song)->forPart('keys')->create();

        $this->actingAs($jo)->getJson(route('api.v1.home'))
            ->assertJsonPath('data.gaps.sets.*.name', ['Funk o’clock', 'Soon'])
            ->assertJsonPath('data.gaps.sets.0.songs.*.title', ['Superstition', 'Le Freak'])
            ->assertJsonPath('data.gaps.sets.0.songs.*.reason', ['You know this song', null])
            ->assertJsonPath('data.gaps.sets.1.songs.0.reason', null);
    });

    it('shows up to five sets, your next jam first with the most people, three songs each (agreed 2026-12-30)', function (): void {
        $jo = homeMember('Jo', ['keys']);
        $next = Jam::factory()->create(['starts_on' => now()->addDay()->toDateString()]);
        Attendance::factory()->for($next)->for($jo->person)->create();
        $later = Jam::factory()->create(['starts_on' => now()->addWeek()->toDateString()]);
        Slot::factory()->for(songOnSet(Set::factory()->for($later)->create(['name' => 'Later']), 'Rehab'))->forPart('keys')->free()->create();
        $quiet = Set::factory()->for($next)->create(['name' => 'Quiet', 'position' => 1]);
        Slot::factory()->for(songOnSet($quiet, 'Hey Ya!'))->forPart('keys')->free()->create();
        $busy = Set::factory()->for($next)->create(['name' => 'Busy', 'position' => 2]);
        foreach (['Valerie', 'Superstition', 'Respect', 'My Girl'] as $position => $title) {
            $song = songOnSet($busy, $title, $position + 1);
            Slot::factory()->for($song)->forPart('keys')->free()->create();
            Slot::factory()->for($song)->forPart('drums')->takenBy(homeMember("Player {$position}")->person)->create();
        }
        $onIt = songOnSet($busy, 'Already on', 5);
        Slot::factory()->for($onIt)->forPart('keys')->free()->create();
        Slot::factory()->for($onIt)->forPart('vocals')->takenBy($jo->person)->create();

        $this->actingAs($jo)->getJson(route('api.v1.home'))
            ->assertJsonPath('data.gaps.total', 6)
            ->assertJsonPath('data.gaps.sets.*.name', ['Busy', 'Quiet', 'Later'])
            ->assertJsonPath('data.gaps.sets.0.songs.*.title', ['Valerie', 'Superstition', 'Respect'])
            ->assertJsonPath('data.gaps.sets.0.more_songs', 1)
            ->assertJsonCount(5, 'data.gaps.sets.0.people') // whoever runs it, and the four drummers
            ->assertJsonPath('data.gaps.sets.1.more_songs', 0);

        foreach (range(1, 3) as $more) {
            Slot::factory()->for(songOnSet(Set::factory()->for($later)->create(['name' => "More {$more}"]), "Song {$more}"))->forPart('keys')->free()->create();
        }

        $this->actingAs($jo)->getJson(route('api.v1.home'))
            ->assertJsonPath('data.gaps.total', 9)
            ->assertJsonCount(5, 'data.gaps.sets');
    });

    it('lists none when you have not said what you play', function (): void {
        Slot::factory()->for(songOnSet(Set::factory()->create(), 'Valerie'))->forPart('bass')->free()->create();

        $this->actingAs(homeMember('Jo'))->getJson(route('api.v1.home'))->assertJsonPath('data.gaps', ['total' => 0, 'sets' => []]);
    });
});

describe('since you last looked', function (): void {
    it('lists unseen notices newest first, and leaving Home marks them seen', function (): void {
        $jo = homeMember('Jo');
        Notice::factory()->for($jo->person)->create(['data' => ['actor' => 'Priya', 'part' => 'Keys', 'song' => 'Valerie', 'jam_id' => 4]]);
        Notice::factory()->for($jo->person)->create(['data' => ['actor' => 'Dan', 'part' => 'Bass', 'song' => 'Hey Ya!', 'jam_id' => null]]);
        Notice::factory()->for($jo->person)->read()->create();
        Notice::factory()->create();

        $this->actingAs($jo)->getJson(route('api.v1.home'))
            ->assertJsonPath('data.since.*.text', ['Dan removed you from bass on Hey Ya!', 'Priya removed you from keys on Valerie'])
            ->assertJsonPath('data.since.1.jam_id', 4);

        $this->actingAs($jo)->postJson(route('api.v1.home.seen'))->assertNoContent();
        $this->actingAs($jo)->getJson(route('api.v1.home'))->assertJsonPath('data.since', []);
    });

    it('moves seen notices under Earlier, the latest two, and says when you last visited (agreed 2026-12-29)', function (): void {
        $jo = homeMember('Jo');
        $this->travelTo(now()->subDay());
        Notice::factory()->for($jo->person)->count(3)->create();
        $this->actingAs($jo)->postJson(route('api.v1.home.seen'))->assertNoContent();
        $visited = now()->toIso8601String();
        $this->travelBack();
        Notice::factory()->for($jo->person)->create(['data' => ['actor' => 'Dan', 'part' => 'Bass', 'song' => 'Hey Ya!', 'jam_id' => null]]);

        $home = $this->actingAs($jo)->getJson(route('api.v1.home'))
            ->assertJsonPath('data.since.*.text', ['Dan removed you from bass on Hey Ya!'])
            ->assertJsonCount(2, 'data.earlier');
        expect($home->json('data.last_visit_at'))->toBe($visited);
    });

    it('only marks seen what Home showed, so news that came in meanwhile stays new', function (): void {
        $jo = homeMember('Jo');
        $shown = Notice::factory()->for($jo->person)->create();
        $meanwhile = Notice::factory()->for($jo->person)->create();

        $this->actingAs($jo)->postJson(route('api.v1.home.seen'), ['up_to' => $shown->id])->assertNoContent();

        expect($shown->fresh()->read_at)->not->toBeNull()
            ->and($meanwhile->fresh()->read_at)->toBeNull();
    });

    it('says who did it, with their photo, and what it is about, for the timeline (agreed 2026-12-29)', function (): void {
        $jo = homeMember('Jo');
        $priya = homeMember('Priya');
        $jam = Jam::factory()->create(['name' => 'Friday jam']);
        $yours = Set::factory()->for($jam)->create(['name' => 'Heavy hour', 'owner_person_id' => $jo->person->id]);
        Notice::factory()->for($jo->person)->create(['type' => NoticeType::SignedUp, 'data' => [
            'set' => 'Heavy hour', 'set_id' => $yours->id, 'jam' => 'Friday jam', 'jam_id' => $jam->id,
            'sign_ups' => [['name' => 'Priya', 'person_id' => $priya->person->id, 'part' => 'Lead guitar', 'song' => 'Enter Sandman']],
        ]]);
        Notice::factory()->for($jo->person)->create(['data' => ['actor' => 'Dan', 'part' => 'Bass', 'song' => 'Hey Ya!', 'jam_id' => null]]);
        Notice::factory()->for($jo->person)->create(['type' => NoticeType::JamAnnounced, 'data' => ['jam' => 'Friday jam', 'jam_id' => $jam->id]]);

        $this->actingAs($jo)->getJson(route('api.v1.home'))
            ->assertJsonPath('data.since.0.who', null)
            ->assertJsonPath('data.since.0.jam', 'Friday jam')
            ->assertJsonPath('data.since.1.who', ['name' => 'Dan', 'photo_url' => null])
            ->assertJsonPath('data.since.1.is_your_set', false)
            ->assertJsonPath('data.since.2.who.name', 'Priya')
            ->assertJsonPath('data.since.2.set', 'Heavy hour')
            ->assertJsonPath('data.since.2.is_your_set', true);
    });

    it('is for people with an account', function (): void {
        $this->getJson(route('api.v1.home'))->assertUnauthorized();
    });
});

it('shows notices with the names jams and sets have now, and the old name once one has gone', function (): void {
    $jo = User::factory()->create();
    $jam = Jam::factory()->create(['name' => 'Monday jam']);
    $set = Set::factory()->for($jam)->create(['name' => "Sam's set"]);
    $gone = Jam::factory()->create(['name' => 'Old jam']);
    Notice::factory()->create(['person_id' => $jo->person->id, 'type' => NoticeType::JamAnnounced, 'key' => 'a', 'data' => ['jam' => 'Monday jam', 'jam_id' => $jam->id]]);
    Notice::factory()->create(['person_id' => $jo->person->id, 'type' => NoticeType::SetsAdded, 'key' => 'b', 'data' => ['jam' => 'Monday jam', 'jam_id' => $jam->id, 'sets' => [['id' => $set->id, 'name' => "Sam's set", 'songs' => ['Valerie']]]]]);
    Notice::factory()->create(['person_id' => $jo->person->id, 'type' => NoticeType::JamAnnounced, 'key' => 'c', 'data' => ['jam' => 'Old jam', 'jam_id' => $gone->id]]);
    $jam->update(['name' => 'Blues night']);
    $set->update(['name' => 'Soul corner']);
    $gone->delete();

    $this->actingAs($jo)->getJson(route('api.v1.home'))
        ->assertJsonPath('data.since.*.text', [
            'Old jam is on the sheet, sign-ups open',
            'New set at Blues night: Soul corner, with Valerie',
            'Blues night is on the sheet, sign-ups open',
        ])
        ->assertJsonPath('data.since.1.bold', ['Blues night', 'Soul corner']);
});

it("opens a notice about one set on the set's page, a deleted set or several sets on their jam", function (): void {
    $jo = User::factory()->create();
    $jam = Jam::factory()->create(['name' => 'Monday jam']);
    $set = Set::factory()->for($jam)->create(['name' => "Sam's set"]);
    $about = ['set' => "Sam's set", 'set_id' => $set->id, 'jam' => 'Monday jam', 'jam_id' => $jam->id];
    $changed = Notice::factory()->create(['person_id' => $jo->person->id, 'type' => NoticeType::SetChanged, 'key' => 'a', 'data' => ['actor' => 'Priya', ...$about, 'as' => 'host', 'changes' => ['renamed this set']]]);
    $deleted = Notice::factory()->create(['person_id' => $jo->person->id, 'type' => NoticeType::SetRubbedOut, 'key' => 'b', 'data' => ['actor' => 'Priya', ...$about, 'what' => 'bass on Valerie']]);
    $added = Notice::factory()->create(['person_id' => $jo->person->id, 'type' => NoticeType::SetsAdded, 'key' => 'c', 'data' => ['jam' => 'Monday jam', 'jam_id' => $jam->id, 'sets' => [['id' => $set->id, 'name' => "Sam's set", 'songs' => ['Valerie']]]]]);

    expect($changed->url())->toBe('/sets/'.$set->id)
        ->and($deleted->url())->toBe('/jams/'.$jam->id)
        ->and($added->url())->toBe('/jams/'.$jam->id);

    $since = collect($this->actingAs($jo)->getJson(route('api.v1.home'))->json('data.since'))->keyBy('id');

    expect($since[$changed->id]['set_id'])->toBe($set->id)
        ->and($since[$deleted->id]['set_id'])->toBeNull()
        ->and($since[$added->id]['set_id'])->toBeNull();
});

it('says which words in a notice to show in bold', function (): void {
    $jo = User::factory()->create();
    Notice::factory()->create(['person_id' => $jo->person->id, 'type' => NoticeType::SignedUp, 'key' => 'a', 'data' => ['sign_ups' => [['name' => 'Priya', 'part' => 'Keys', 'song' => 'Jolene']]]]);

    $this->actingAs($jo)->getJson(route('api.v1.home'))
        ->assertJsonPath('data.since.0.text', 'Priya signed up for keys on Jolene')
        ->assertJsonPath('data.since.0.bold', ['Priya', 'keys', 'Jolene']);
});

it('lists the parts you play soonest jam first, with no reasons, when suggestions are off (agreed 2026-12-30)', function (): void {
    $jo = homeMember('Jo', ['keys']);
    $jo->forceFill(['suggestions' => false])->save();
    $soon = Set::factory()->for(Jam::factory()->create(['starts_on' => now()->addDay()->toDateString()]))->create(['name' => 'Soon']);
    Slot::factory()->for(songOnSet($soon, 'Hey Ya!'))->forPart('keys')->free()->create();
    $known = songOnSet(Set::factory()->for(Jam::factory()->create(['starts_on' => now()->addWeek()->toDateString()]))->create(['name' => 'Later']), 'Superstition');
    Slot::factory()->for($known)->forPart('keys')->free()->create();
    Capability::factory()->for($jo->person)->for($known->song)->forPart('keys')->create();

    $this->actingAs($jo)->getJson(route('api.v1.home'))
        ->assertJsonPath('data.gaps.sets.*.name', ['Soon', 'Later'])
        ->assertJsonPath('data.gaps.sets.1.songs.0.reason', null);
});

it('turns suggestions from what you’ve played off and on in Preferences', function (): void {
    $jo = homeMember('Jo');

    $this->actingAs($jo)->getJson(route('api.v1.me'))->assertJsonPath('data.suggestions', true);
    $this->actingAs($jo)->putJson(route('api.v1.me.suggestions.update'), ['on' => false])->assertOk()->assertJsonPath('data.suggestions', false);
    expect($jo->fresh()->suggestions)->toBeFalse();
    $this->actingAs($jo)->putJson(route('api.v1.me.suggestions.update'), ['on' => 'maybe'])->assertUnprocessable();
});
