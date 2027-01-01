<?php

use App\Enums\AttendanceStatus;
use App\Models\Attendance;
use App\Models\Jam;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\Song;
use App\Models\User;
use App\Models\Venue;

describe('the jams list', function (): void {
    it('lists the jam in session first, then upcoming soonest first, then finished latest first', function (): void {
        $later = Jam::factory()->create(['name' => 'Later', 'starts_on' => now()->addWeeks(3)]);
        $soon = Jam::factory()->create(['name' => 'Soon', 'starts_on' => now()->addWeek()]);
        $live = Jam::factory()->inSession()->create(['name' => 'Live']);
        $old = Jam::factory()->finished()->create(['name' => 'Old', 'starts_on' => now()->subMonths(2)]);
        $recent = Jam::factory()->finished()->create(['name' => 'Recent', 'starts_on' => now()->subWeek()]);

        $this->actingAs(User::factory()->create())->getJson(route('api.v1.jams.index'))
            ->assertOk()
            ->assertJsonPath('data.*.name', ['Live', 'Soon', 'Later', 'Recent', 'Old']);
    });

    it("says how many songs you're on, how many sets there are, and whether you're coming", function (): void {
        $user = User::factory()->create();
        $jam = Jam::factory()->create();
        $set = Set::factory()->for($jam)->create();
        Set::factory()->for($jam)->create();
        $valerie = SetSong::factory()->for($set)->create();
        Slot::factory()->for($valerie)->forPart('bass')->takenBy($user->person)->create();
        Slot::factory()->for($valerie)->forPart('vocals')->takenBy($user->person)->create();
        Slot::factory()->for(SetSong::factory()->for($set))->forPart('keys')->takenBy($user->person)->create();
        Slot::factory()->for(SetSong::factory()->for($set))->forPart('keys')->free()->create();
        Attendance::factory()->for($jam)->for($user->person)->create(['status' => AttendanceStatus::Coming]);

        $this->actingAs($user)->getJson(route('api.v1.jams.index'))
            ->assertOk()
            // The card's going line and your songs are checked under "the jam card".
            ->assertJson(['data' => [[
                'id' => $jam->id,
                'name' => $jam->name,
                'starts_on' => $jam->starts_on->toDateString(),
                'start_time' => null,
                'venue_name' => null,
                'status' => 'upcoming',
                'is_taking_names' => true,
                'sets_count' => 2,
                'played_songs_count' => 0,
                'featured_sets' => [],
                'your_song_count' => 2,
                'your_played_song_count' => 0,
                'your_attendance' => 'coming',
                'is_here' => false,
                'can_check_in' => false,
            ]]]);
    });

    it('leaves out a count of free parts (agreed 2026-12-29)', function (): void {
        $jam = Jam::factory()->create();
        Slot::factory()->for(SetSong::factory()->for(Set::factory()->for($jam)))->forPart('bass')->free()->create();

        $this->actingAs(User::factory()->create())->getJson(route('api.v1.jams.index'))
            ->assertOk()
            ->assertJsonMissingPath('data.0.free_parts_count');
    });

    it('counts the songs played at a finished jam', function (): void {
        $set = Set::factory()->for(Jam::factory()->finished())->create();
        SetSong::factory()->for($set)->count(2)->create(['played_at' => now()->subDay()]);
        SetSong::factory()->for($set)->create();
        SetSong::factory()->for($set)->create(['played_at' => now()->subDay()])->delete();

        $this->actingAs(User::factory()->create())->getJson(route('api.v1.jams.index'))
            ->assertJsonPath('data.0.played_songs_count', 2);
    });

    it('counts the songs you were on that got played', function (): void {
        $user = User::factory()->create();
        $set = Set::factory()->for(Jam::factory()->finished())->create();
        $played = SetSong::factory()->for($set)->create(['played_at' => now()->subDay()]);
        Slot::factory()->for($played)->forPart('bass')->takenBy($user->person)->create();
        Slot::factory()->for($played)->forPart('vocals')->takenBy($user->person)->create();
        Slot::factory()->for(SetSong::factory()->for($set))->forPart('bass')->takenBy($user->person)->create();
        Slot::factory()->for(SetSong::factory()->for($set)->create(['played_at' => now()->subDay()]))->forPart('bass')->free()->create();

        $this->actingAs($user)->getJson(route('api.v1.jams.index'))
            ->assertJsonPath('data.0.your_song_count', 2)
            ->assertJsonPath('data.0.your_played_song_count', 1);
    });

    it('needs a login', function (): void {
        $this->getJson(route('api.v1.jams.index'))->assertUnauthorized();
    });
});

describe("a jam's sheet", function (): void {
    it("says how many are going, with the others A–Z and when they'll arrive", function (): void {
        $user = User::factory()->create();
        $jam = Jam::factory()->create();
        Attendance::factory()->for($jam)->for($user->person)->create();
        foreach (['Zed', 'Ann', 'Bo', 'Cy'] as $name) {
            Attendance::factory()->for($jam)->for(Person::factory()->create(['name' => $name]))->create();
        }
        Attendance::factory()->for($jam)->notComing()->create();

        $this->actingAs($user)->getJson(route('api.v1.jams.show', $jam))
            ->assertOk()
            ->assertJsonPath('data.going.count', 5)
            ->assertJsonPath('data.going.people.*.person.name', ['Ann', 'Bo', 'Cy', 'Zed'])
            ->assertJsonPath('data.going.people.0.arriving_at', null);
    });

    it('sends at most ten of the others going, for the line to unfold to', function (): void {
        $jam = Jam::factory()->create();
        Attendance::factory()->count(12)->for($jam)->create();

        $this->actingAs(User::factory()->create())->getJson(route('api.v1.jams.show', $jam))
            ->assertJsonPath('data.going.count', 12)
            ->assertJsonCount(10, 'data.going.people');
    });

    it('shows the sets in order with their songs, slots and who is down', function (): void {
        $user = User::factory()->create();
        $host = Person::factory()->account()->create(['name' => 'Lee']);
        $jam = Jam::factory()->create(['host_person_id' => $host->id]);
        $second = Set::factory()->for($jam)->create(['name' => 'Closing set', 'position' => 2]);
        $first = Set::factory()->for($jam)->create(['name' => 'Early doors', 'position' => 1, 'owner_person_id' => $user->person->id]);
        $song = SetSong::factory()->for($first)->for(Song::factory()->create(['title' => 'Valerie', 'artist' => 'Amy Winehouse']))->create();
        $priya = Person::factory()->account()->create(['name' => 'Priya']);
        $guest = Person::factory()->guest()->create(['name' => 'Big Steve']);
        Slot::factory()->for($song)->forPart('vocals')->takenBy($priya)->create(['position' => 1]);
        Slot::factory()->for($song)->forPart('bass')->takenBy($user->person)->create(['position' => 2]);
        Slot::factory()->for($song)->forPart('drums')->takenBy($guest)->create(['position' => 3]);
        Slot::factory()->for($song)->forPart('keys')->free()->create(['position' => 4]);
        Attendance::factory()->for($jam)->for($priya)->notComing()->create();

        $response = $this->actingAs($user)->getJson(route('api.v1.jams.show', $jam))->assertOk();

        $response
            ->assertJsonPath('data.host.name', 'Lee')
            ->assertJsonPath('data.your_attendance', null)
            ->assertJsonPath('data.abilities.set_attendance', true)
            ->assertJsonPath('data.sets.*.name', ['Early doors', 'Closing set'])
            ->assertJsonPath('data.sets.0.owner.kind', 'you')
            ->assertJsonPath('data.sets.0.songs.0.title', 'Valerie')
            ->assertJsonPath('data.sets.0.songs.0.slots.*.part.name', ['Vocals', 'Bass', 'Drums', 'Keys'])
            ->assertJsonPath('data.sets.0.songs.0.slots.*.person.kind', ['someone', 'you', 'guest', null])
            ->assertJsonPath('data.sets.0.songs.0.slots.0.person.attendance', 'not_coming')
            ->assertJsonPath('data.sets.0.songs.0.slots.3.abilities', ['sign_up' => true, 'swap_to' => false, 'take_name_off' => false, 'ask_to_swap' => false, 'show_interest' => true])
            ->assertJsonPath('data.sets.0.songs.0.slots.1.abilities', ['sign_up' => false, 'swap_to' => false, 'take_name_off' => true, 'ask_to_swap' => false, 'show_interest' => false]);
        expect($second->id)->toBe($response->json('data.sets.1.id'));
    });

    it('shows a former member without their name', function (): void {
        $set = Set::factory()->create();
        Slot::factory()->for(SetSong::factory()->for($set))->forPart('bass')->takenBy(Person::factory()->anonymised()->create())->create();

        $this->actingAs(User::factory()->create())->getJson(route('api.v1.jams.show', $set->jam))
            ->assertJsonPath('data.sets.0.songs.0.slots.0.person.name', 'Former member')
            ->assertJsonPath('data.sets.0.songs.0.slots.0.person.kind', 'former');
    });

    it('says a set is not taking names when its jam is not', function (): void {
        $set = Set::factory()->for(Jam::factory()->notTakingNames())->create();

        $this->actingAs(User::factory()->create())->getJson(route('api.v1.jams.show', $set->jam))
            ->assertJsonPath('data.sets.0.is_taking_names', false);
    });

    it('is 404 for a jam that does not exist', function (): void {
        $this->actingAs(User::factory()->create())->getJson(route('api.v1.jams.show', 999))->assertNotFound();
    });
});

describe('the jam card', function (): void {
    it("says who's going and lists your songs under their sets, in running order", function (): void {
        $user = User::factory()->create();
        $jo = Person::factory()->create(['name' => 'Jo']);
        $jam = Jam::factory()->create(['starts_on' => now()->addWeek()->toDateString()]);
        $soul = Set::factory()->for($jam)->create(['name' => 'Soul corner', 'owner_person_id' => $jo->id, 'position' => 2]);
        $heavy = Set::factory()->for($jam)->create(['name' => 'Heavy hour', 'owner_person_id' => $user->person->id, 'position' => 1]);
        foreach ([[$soul, 'Respect', ['bass', 'vocals']], [$soul, 'Valerie', ['bass']], [$heavy, 'Paranoid', ['vocals']]] as $i => [$set, $title, $parts]) {
            $song = SetSong::factory()->for($set)->create(['song_id' => Song::factory()->create(['title' => $title])->id, 'position' => $i + 1]);
            foreach ($parts as $position => $part) {
                Slot::factory()->for($song)->forPart($part)->create(['person_id' => $user->person->id, 'position' => $position + 1]);
            }
        }
        Attendance::factory()->for($jam)->for($user->person)->create();
        Attendance::factory()->for($jam)->for(Person::factory()->create(['name' => 'Priya']))->create();

        $this->actingAs($user)->getJson(route('api.v1.jams.index'))
            ->assertJsonPath('data.0.going.count', 2)
            ->assertJsonPath('data.0.going.people.*.person.name', ['Priya'])
            ->assertJsonPath('data.0.your_sets.*.name', ['Heavy hour', 'Soul corner'])
            ->assertJsonPath('data.0.your_sets.*.run_by', [null, 'Jo'])
            // Members aren't told a place: the order can change until the host starts a set (user decision 2027-01-01).
            ->assertJsonPath('data.0.your_sets.*.place', [null, null])
            ->assertJsonPath('data.0.your_sets.1.songs.*.title', ['Respect', 'Valerie'])
            ->assertJsonPath('data.0.your_sets.1.songs.0.parts', ['Bass', 'Vocals']);

        $jam->forceFill(['host_person_id' => $user->person->id])->save();
        $this->actingAs($user)->getJson(route('api.v1.jams.index'))->assertJsonPath('data.0.your_sets.*.place', [1, 2]);
    });

    it('leaves both off a finished jam', function (): void {
        $user = User::factory()->create();
        Jam::factory()->finished()->create();

        $this->actingAs($user)->getJson(route('api.v1.jams.index'))
            ->assertJsonPath('data.0.going', null)
            ->assertJsonPath('data.0.your_sets', []);
    });
});

it('finds jams by name, venue, set or song, finished ones too, saying why when it is not the name', function (): void {
    $this->actingAs(User::factory()->create());
    $byName = Jam::factory()->create(['name' => 'Blues night', 'starts_on' => today()->addDays(9)]);
    $bySong = Jam::factory()->finished()->create(['name' => 'Friday jam', 'starts_on' => today()->subDays(40)]);
    $set = Set::factory()->for($bySong)->create(['name' => 'Soul corner']);
    SetSong::factory()->for($set)->for(Song::factory()->create(['title' => 'Sweet Home Chicago', 'artist' => 'Blues Brothers']))->create();
    $bySet = Jam::factory()->create(['name' => 'Second Friday', 'starts_on' => today()->addDays(20)]);
    Set::factory()->for($bySet)->create(['name' => 'Delta blues hour']);
    $byVenue = Jam::factory()->for(Venue::factory()->create(['name' => 'The Blues Bar']))->create(['name' => 'Open mic', 'starts_on' => today()->addDays(30)]);
    Jam::factory()->create(['name' => 'Soul night', 'starts_on' => today()->addDays(12)]);

    $found = $this->getJson('/api/v1/jams?search=BLUES')->assertOk()->json('data');

    expect(collect($found)->mapWithKeys(fn (array $jam): array => [$jam['id'] => $jam['found_by']])->all())->toBe([
        $byName->id => null,
        $bySet->id => 'set: Delta blues hour',
        $byVenue->id => 'at The Blues Bar',
        $bySong->id => 'song: Sweet Home Chicago (Blues Brothers)',
    ]);
    expect($this->getJson('/api/v1/jams')->json('data'))->toHaveCount(5)
        ->and($this->getJson('/api/v1/jams')->json('data.0.found_by'))->toBeNull();
});
