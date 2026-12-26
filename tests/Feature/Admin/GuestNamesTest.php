<?php

use App\Filament\Resources\GuestNames\Pages\ManageGuestNames;
use App\Models\Attendance;
use App\Models\Jam;
use App\Models\Notice;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\User;
use App\Support\People\GuestNames;
use Filament\Actions\Testing\TestAction;
use Livewire\Livewire;

beforeEach(function (): void {
    $this->actingAs(User::factory()->admin()->create(['name' => 'Priya Admin']));
});

/** A guest written in at a jam, on bass in one song. */
function writtenIn(string $name, ?Jam $jam = null): Person
{
    $guest = Person::factory()->create(['name' => $name, 'user_id' => null]);
    Slot::factory()->for(SetSong::factory()->for(Set::factory()->for($jam ?? Jam::factory())))->forPart('bass')->takenBy($guest)->create();

    return $guest;
}

function memberCalled(string $name): User
{
    $user = User::factory()->create(['name' => $name]);
    $user->person->forceFill(['name' => $name])->save();

    return $user;
}

it('lists each written-in name once, with its slots and the member it looks like', function (): void {
    // A name no made-up member will share, so the match can't pick someone else (flaky in CI, 2026-12-26).
    memberCalled('Zebedee Taylor');
    $first = writtenIn('Big Dave');
    $again = writtenIn('big dave');
    $sam = writtenIn('Zebedee');

    Livewire::test(ManageGuestNames::class)
        ->assertCanSeeTableRecords([$first, $sam])
        ->assertCanNotSeeTableRecords([$again])
        ->assertTableColumnStateSet('slots', 2, $first)
        ->assertSee('Looks like Zebedee Taylor');
});

it('moves every slot written in under a name to the member it really was, and tells them', function (): void {
    $sam = memberCalled('Sam Taylor');
    $jam = Jam::factory()->create();
    $one = writtenIn('Sammy T', $jam);
    $two = writtenIn('Sammy T');
    Attendance::factory()->create(['person_id' => $one->id, 'jam_id' => $jam->id]);

    Livewire::test(ManageGuestNames::class)
        ->callAction(TestAction::make('match')->table($one), data: ['member_person_id' => $sam->person->id])
        ->assertHasNoFormErrors();

    expect(Slot::query()->where('person_id', $sam->person->id)->count())->toBe(2)
        ->and(Attendance::query()->where('person_id', $sam->person->id)->count())->toBe(1)
        ->and($one->fresh()->merged_into_person_id)->toBe($sam->person->id)
        ->and($two->fresh()->isGuest())->toBeFalse()
        ->and(GuestNames::query()->count())->toBe(0)
        ->and(Notice::query()->where('person_id', $sam->person->id)->sole()->text())
        ->toBe('Priya Admin put 2 parts written in as “Sammy T” under your name');
});

it('merges names that were one guest', function (): void {
    $dave = writtenIn('Big Dave');
    $dave2 = writtenIn('Dave (drums)');
    $dave3 = writtenIn('Dave D');

    Livewire::test(ManageGuestNames::class)
        ->callAction(TestAction::make('mergeInto')->table($dave2), data: ['kept_person_id' => $dave->id])
        ->assertHasNoFormErrors();
    Livewire::test(ManageGuestNames::class)
        ->selectTableRecords([$dave->id, $dave3->id])
        ->callAction(TestAction::make('merge')->table()->bulk(), data: ['kept_person_id' => $dave->id])
        ->assertHasNoFormErrors();

    expect(Slot::query()->where('person_id', $dave->id)->count())->toBe(3)
        ->and(GuestNames::query()->pluck('name')->all())->toBe(['Big Dave']);
});

it("doesn't list members, former members or guests already matched", function (): void {
    $member = memberCalled('Jo Bloggs');
    Person::factory()->create(['name' => 'Former member', 'user_id' => null, 'anonymised_at' => now()]);
    $matched = writtenIn('Jo B');
    $matched->forceFill(['merged_into_person_id' => $member->person->id])->save();

    expect(GuestNames::query()->count())->toBe(0);
});
