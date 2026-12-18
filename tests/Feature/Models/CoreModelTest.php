<?php

use App\Enums\AttendanceStatus;
use App\Enums\JamStatus;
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
use Illuminate\Database\QueryException;

it('starts with the standard parts in order', function (): void {
    expect(Part::query()->where('is_standard', true)->orderBy('position')->pluck('name')->all())
        ->toBe(['Vocals', 'Lead guitar', 'Rhythm guitar', 'Bass', 'Drums', 'Keys']);
});

it('keeps written-in parts apart from the standard ones, with who added them', function (): void {
    $owner = Person::factory()->account()->create(['name' => 'Priya']);
    $sax = Part::factory()->writtenInBy($owner)->create(['name' => 'Sax']);

    expect($sax->is_standard)->toBeFalse()
        ->and($sax->addedBy->name)->toBe('Priya')
        ->and(Part::query()->where('is_standard', true)->count())->toBe(6);
});

it('builds a whole sheet from the core things and links', function (): void {
    $jam = Jam::factory()->create();
    $owner = Person::factory()->account()->create(['name' => 'Priya']);
    $set = Set::factory()->for($jam)->for($owner, 'owner')->create(['name' => 'Early doors']);
    $setSong = SetSong::factory()->for($set)->for(Song::factory()->create(['title' => 'Valerie']))->create();
    $guest = Person::factory()->guest()->create(['name' => 'Big Steve']);
    Slot::factory()->for($setSong)->forPart('bass')->takenBy($guest)->create();
    Slot::factory()->for($setSong)->forPart('drums')->free()->create();
    Attendance::factory()->for($jam)->for($guest)->checkedIn()->create();

    $sheet = $jam->fresh()->load('sets.owner', 'sets.setSongs.song', 'sets.setSongs.slots.part', 'sets.setSongs.slots.person', 'attendances.person');
    $slots = $sheet->sets->first()->setSongs->first()->slots;

    expect($sheet->sets->first()->owner->name)->toBe('Priya')
        ->and($sheet->sets->first()->setSongs->first()->song->title)->toBe('Valerie')
        ->and($slots->firstWhere('part.key', 'bass')->person->name)->toBe('Big Steve')
        ->and($slots->firstWhere('part.key', 'drums')->isFree())->toBeTrue()
        ->and($sheet->attendances->first()->status)->toBe(AttendanceStatus::Coming)
        ->and($sheet->attendances->first()->checked_in_at)->not->toBeNull();
});

it('lets a set be planned with no jam yet', function (): void {
    $set = Set::factory()->planned()->create();

    expect($set->isPlanned())->toBeTrue()
        ->and($set->jam)->toBeNull();
});

it('bumps the version on every change people make together', function (string $model): void {
    $record = $model::factory()->create();
    expect($record->version)->toBe(1);

    $record->update($model === Jam::class ? ['name' => 'Renamed'] : ['position' => $record->position + 1]);
    $record->update($model === Jam::class ? ['name' => 'Renamed again'] : ['position' => $record->position + 1]);

    expect($record->fresh()->version)->toBe(3);
})->with([
    'set' => Set::class,
    'set song' => SetSong::class,
    'slot' => Slot::class,
    'jam' => Jam::class,
]);

it('lets a person play several parts on a song but not the same part twice', function (): void {
    $setSong = SetSong::factory()->create();
    $person = Person::factory()->create();
    Slot::factory()->for($setSong)->forPart('vocals')->takenBy($person)->create();
    Slot::factory()->for($setSong)->forPart('rhythm_guitar')->takenBy($person)->create();

    expect($person->slots()->count())->toBe(2)
        ->and(fn () => Slot::factory()->for($setSong)->forPart('vocals')->takenBy($person)->create())
        ->toThrow(QueryException::class);
});

it('allows any number of free slots on a set song', function (): void {
    $setSong = SetSong::factory()->create();

    Slot::factory()->count(3)->for($setSong)->free()->create();

    expect($setSong->slots()->count())->toBe(3);
});

it('only lets a person be on a jam once', function (): void {
    $jam = Jam::factory()->create();
    $person = Person::factory()->create();
    Attendance::factory()->for($jam)->for($person)->create();

    expect(fn () => Attendance::factory()->for($jam)->for($person)->notComing()->create())
        ->toThrow(QueryException::class);
});

it('soft deletes sets, set songs, slots and jams so Undo can put them back', function (string $model): void {
    $record = $model::factory()->create();

    $record->delete();
    expect($model::query()->find($record->id))->toBeNull();

    $record->restore();
    expect($model::query()->find($record->id))->not->toBeNull();
})->with([Set::class, SetSong::class, Slot::class, Jam::class]);

it('tells guests, accounts and former members apart', function (): void {
    $account = Person::factory()->account()->create();
    $guest = Person::factory()->guest()->create();
    $former = Person::factory()->anonymised()->create();

    expect($account->isGuest())->toBeFalse()
        ->and($account->user)->toBeInstanceOf(User::class)
        ->and($guest->isGuest())->toBeTrue()
        ->and($former->isGuest())->toBeFalse()
        ->and($former->isAnonymised())->toBeTrue()
        ->and($former->name)->toBe('Former member');
});

it('gives every factory-made account a person of the same name', function (): void {
    $user = User::factory()->create(['name' => 'Alex Rivera']);

    expect($user->person->name)->toBe('Alex Rivera');
});

it('keeps a person when their account is deleted', function (): void {
    $person = Person::factory()->account()->create();
    Slot::factory()->takenBy($person)->create();

    $person->user->delete();

    expect($person->fresh()->user_id)->toBeNull()
        ->and($person->slots()->count())->toBe(1);
});

it('records the parts someone plays and which parts conflict', function (): void {
    $bass = Part::query()->where('key', 'bass')->firstOrFail();
    $drums = Part::query()->where('key', 'drums')->firstOrFail();
    $vocals = Part::query()->where('key', 'vocals')->firstOrFail();
    $person = Person::factory()->create();

    $person->parts()->attach($bass);
    $drums->conflicts()->attach($vocals);

    expect($person->parts->pluck('key')->all())->toBe(['bass'])
        ->and($drums->conflicts->pluck('key')->all())->toBe(['vocals']);
});

it('keeps a song\'s usual parts in order', function (): void {
    $song = Song::factory()->standard()->create();
    $parts = Part::query()->whereIn('key', ['drums', 'vocals', 'bass'])->get()->keyBy('key');

    $song->usualParts()->attach([
        $parts['vocals']->id => ['position' => 1],
        $parts['bass']->id => ['position' => 2],
        $parts['drums']->id => ['position' => 3],
    ]);

    expect($song->usualParts->pluck('key')->all())->toBe(['vocals', 'bass', 'drums'])
        ->and($song->is_standard)->toBeTrue();
});

it('casts jam and attendance states to enums', function (): void {
    $jam = Jam::factory()->inSession()->create();

    expect($jam->status)->toBe(JamStatus::InSession)
        ->and($jam->isInSession())->toBeTrue()
        ->and(Jam::factory()->finished()->create()->status)->toBe(JamStatus::Finished);
});

it('records what a person can play on a song, once per part', function (): void {
    $person = Person::factory()->create();
    $song = Song::factory()->create();
    Capability::factory()->for($person)->for($song)->forPart('bass')->create();
    Capability::factory()->for($person)->for($song)->forPart('vocals')->create();

    expect($person->capabilities()->with('part')->get()->pluck('part.key')->sort()->values()->all())->toBe(['bass', 'vocals'])
        ->and($song->capabilities)->toHaveCount(2)
        ->and(fn () => Capability::factory()->for($person)->for($song)->forPart('bass')->create())
        ->toThrow(QueryException::class);
});
