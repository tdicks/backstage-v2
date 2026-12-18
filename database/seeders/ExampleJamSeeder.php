<?php

namespace Database\Seeders;

use App\Enums\AttendanceStatus;
use App\Models\Attendance;
use App\Models\Capability;
use App\Models\Jam;
use App\Models\Part;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\Song;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Collection;

/**
 * An upcoming jam with a few sets, for building and trying the sheet locally. Mirrors the
 * example sheet: "Test User" runs Heavy hour, plays guitar and bass, and has a planned set.
 */
class ExampleJamSeeder extends Seeder
{
    /**
     * Songs in the songbook: [title, artist, standard?, usual part keys].
     *
     * @var list<array{0: string, 1: string, 2: bool, 3: list<string>}>
     */
    private const array SONGS = [
        ['Valerie', 'Amy Winehouse', true, ['vocals', 'rhythm_guitar', 'keys', 'bass', 'drums']],
        ['Superstition', 'Stevie Wonder', true, ['vocals', 'keys', 'bass', 'drums']],
        ['Enter Sandman', 'Metallica', true, ['vocals', 'lead_guitar', 'rhythm_guitar', 'bass', 'drums']],
        ['Mr Brightside', 'The Killers', true, ['vocals', 'lead_guitar', 'bass', 'drums']],
        ['Back in Black', 'AC/DC', false, ['vocals', 'lead_guitar', 'rhythm_guitar', 'bass', 'drums']],
        ['Come Together', 'The Beatles', false, ['vocals', 'lead_guitar', 'bass', 'drums']],
        ['Dreams', 'Fleetwood Mac', false, ['vocals', 'rhythm_guitar', 'keys', 'bass', 'drums']],
    ];

    public function run(): void
    {
        $you = User::query()->where('email', 'test@example.com')->firstOrFail()->person;
        $host = User::query()->where('email', 'admin@example.com')->firstOrFail()->person;
        $people = collect(['Priya', 'Jo', 'Lee', 'Marco', 'Sam', 'Dan'])
            ->mapWithKeys(fn (string $name): array => [$name => Person::factory()->account()->create(['name' => $name])]);
        $people['Big Steve'] = Person::factory()->guest()->create(['name' => 'Big Steve']);
        $people['You'] = $you;

        $parts = Part::query()->pluck('id', 'key');
        $songs = $this->addSongs($parts, $host);

        $you->parts()->sync([$parts['rhythm_guitar'], $parts['bass']]);
        Capability::factory()->for($you)->for($songs['Valerie'])->forPart('bass')->create();
        Capability::factory()->for($you)->for($songs['Enter Sandman'])->forPart('rhythm_guitar')->create();

        $jam = Jam::factory()->for($host, 'host')->create([
            'name' => 'Friday jam',
            'starts_on' => now()->next('Friday')->toDateString(),
            'description' => 'Back room. Doors 7.30, first set 8.',
        ]);

        $this->addSet($jam, $people['Priya'], 'Early doors', 1, true, [
            'Valerie' => ['vocals' => 'Priya', 'rhythm_guitar' => null, 'keys' => null, 'bass' => 'You', 'drums' => null],
            'Superstition' => ['vocals' => null, 'keys' => 'Jo', 'bass' => null, 'drums' => 'Lee'],
        ], $songs, $parts, $people);

        $this->addSet($jam, $you, 'Heavy hour', 2, true, [
            'Enter Sandman' => ['vocals' => null, 'rhythm_guitar' => 'You', 'bass' => null, 'drums' => 'Marco'],
            'Back in Black' => ['vocals' => 'Big Steve', 'lead_guitar' => null, 'bass' => 'Dan', 'drums' => null],
        ], $songs, $parts, $people);

        $this->addSet($jam, $people['Sam'], 'Closing set', 3, false, [
            'Mr Brightside' => ['vocals' => 'Sam', 'lead_guitar' => null, 'bass' => 'Dan', 'drums' => null],
        ], $songs, $parts, $people);

        $planned = Set::factory()->planned()->for($you, 'owner')->create(['name' => 'Seventies half hour', 'position' => 1]);
        SetSong::factory()->for($planned)->for($songs['Dreams'])->create(['position' => 1]);

        foreach (['You', 'Priya', 'Jo', 'Marco', 'Sam', 'Dan', 'Big Steve'] as $name) {
            Attendance::factory()->for($jam)->for($people[$name])->create();
        }

        Attendance::factory()->for($jam)->for($people['Lee'])->create(['status' => AttendanceStatus::NotComing]);
    }

    /**
     * @param  Collection<string, int>  $parts
     * @return Collection<string, Song>
     */
    private function addSongs(Collection $parts, Person $addedBy): Collection
    {
        return collect(self::SONGS)->mapWithKeys(function (array $row) use ($parts, $addedBy): array {
            [$title, $artist, $isStandard, $usualParts] = $row;
            $song = Song::factory()->for($addedBy, 'addedBy')->create([
                'title' => $title,
                'artist' => $artist,
                'is_standard' => $isStandard,
            ]);

            foreach ($usualParts as $position => $key) {
                $song->usualParts()->attach($parts[$key], ['position' => $position + 1]);
            }

            return [$title => $song];
        });
    }

    /**
     * @param  array<string, array<string, string|null>>  $sheet  song title => part key => holder name (null = free)
     * @param  Collection<string, Song>  $songs
     * @param  Collection<string, int>  $parts
     * @param  Collection<string, Person>  $people
     */
    private function addSet(Jam $jam, Person $owner, string $name, int $position, bool $isTakingNames, array $sheet, Collection $songs, Collection $parts, Collection $people): void
    {
        $set = Set::factory()->for($jam)->for($owner, 'owner')->create([
            'name' => $name,
            'position' => $position,
            'is_taking_names' => $isTakingNames,
        ]);

        foreach (array_keys($sheet) as $songPosition => $title) {
            $setSong = SetSong::factory()->for($set)->for($songs[$title])->create(['position' => $songPosition + 1]);

            foreach (array_keys($sheet[$title]) as $slotPosition => $key) {
                $holder = $sheet[$title][$key];
                Slot::factory()->for($setSong)->create([
                    'part_id' => $parts[$key],
                    'person_id' => $holder === null ? null : $people[$holder]->id,
                    'position' => $slotPosition + 1,
                ]);
            }
        }
    }
}
