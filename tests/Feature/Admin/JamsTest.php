<?php

use App\Actions\Jams\SetAttendance;
use App\Enums\AttendanceStatus;
use App\Enums\JamStatus;
use App\Filament\Resources\Jams\Pages\EditJam;
use App\Filament\Resources\Jams\Pages\ListJams;
use App\Filament\Resources\Jams\RelationManagers\AttendancesRelationManager;
use App\Filament\Resources\Jams\RelationManagers\SetSongsRelationManager;
use App\Filament\Resources\Jams\RelationManagers\SetsRelationManager;
use App\Models\Attendance;
use App\Models\Jam;
use App\Models\Part;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\Song;
use App\Models\User;
use App\Models\Venue;
use Filament\Actions\Testing\TestAction;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Support\Facades\DB;
use Livewire\Livewire;

beforeEach(function (): void {
    $this->actingAs(User::factory()->admin()->create());
});

it('lists every jam, with finished and deleted ones in their own tabs', function (): void {
    $upcoming = Jam::factory()->create(['name' => 'Next Friday']);
    $finished = Jam::factory()->finished()->create(['name' => 'Last Friday']);
    $deleted = Jam::factory()->create(['name' => 'Cancelled']);
    $deleted->delete();

    Livewire::test(ListJams::class)
        ->assertCanSeeTableRecords([$upcoming, $finished])
        ->assertCanNotSeeTableRecords([$deleted])
        ->set('activeTab', 'finished')
        ->assertCanSeeTableRecords([$finished])
        ->assertCanNotSeeTableRecords([$upcoming])
        ->set('activeTab', 'deleted')
        ->assertCanSeeTableRecords([$deleted]);
});

it('opens a finished jam again, in session or upcoming, optionally with sign-ups open', function (): void {
    $jam = Jam::factory()->finished()->create(['is_taking_names' => false]);

    Livewire::test(ListJams::class)
        ->assertActionHidden(TestAction::make('finish')->table($jam))
        ->callAction(TestAction::make('openAgain')->table($jam), data: ['to' => 'upcoming', 'open_sign_ups' => true])
        ->assertNotified();

    expect($jam->fresh())->status->toBe(JamStatus::Upcoming)->is_taking_names->toBeTrue();
});

it('finishes a jam in session, or puts it back to upcoming', function (): void {
    $finishing = Jam::factory()->inSession()->create();
    $mistake = Jam::factory()->inSession()->create();

    Livewire::test(ListJams::class)
        ->assertActionHidden(TestAction::make('openAgain')->table($finishing))
        ->callAction(TestAction::make('finish')->table($finishing))
        ->callAction(TestAction::make('backToUpcoming')->table($mistake));

    expect($finishing->fresh()->status)->toBe(JamStatus::Finished)
        ->and($mistake->fresh()->status)->toBe(JamStatus::Upcoming);
});

it('deletes a jam and brings it back with the sets deleted with it, not ones rubbed out before', function (): void {
    $jam = Jam::factory()->create();
    $kept = Set::factory()->for($jam)->create();
    $rubbedOut = Set::factory()->for($jam)->create();
    $this->travelTo(now()->subHour());
    $rubbedOut->delete();
    $this->travelBack();

    Livewire::test(ListJams::class)->callAction(TestAction::make('delete')->table($jam));
    expect(Jam::query()->find($jam->id))->toBeNull();

    Livewire::test(ListJams::class)
        ->set('activeTab', 'deleted')
        ->callAction(TestAction::make('restore')->table($jam));

    expect(Jam::query()->find($jam->id))->not->toBeNull()
        ->and($jam->sets()->pluck('id')->all())->toBe([$kept->id]);
});

it('saves details through the app’s rules', function (): void {
    $jam = Jam::factory()->create(['name' => 'Friday jam', 'start_time' => null]);
    $venue = Venue::factory()->create(['name' => 'The Fox']);

    Livewire::test(EditJam::class, ['record' => $jam->id])
        ->fillForm(['name' => 'Christmas jam', 'start_time' => '20:30', 'end_time' => '00:30', 'venue_id' => $venue->id])
        ->call('save')
        ->assertHasNoFormErrors();

    expect($jam->fresh())
        ->name->toBe('Christmas jam')
        ->startTimeForPeople()->toBe('20:30')
        ->endTimeForPeople()->toBe('00:30')
        ->venue_id->toBe($venue->id)
        ->version->toBe($jam->version + 1);
});

it('checks people in and out after the jam, to put the record straight', function (): void {
    $jam = Jam::factory()->finished()->create();
    $jo = Person::factory()->account()->create(['name' => 'Jo']);
    $here = Attendance::factory()->create(['jam_id' => $jam->id, 'person_id' => $jo->id]);

    Livewire::test(AttendancesRelationManager::class, ['ownerRecord' => $jam, 'pageClass' => EditJam::class])
        ->assertCanSeeTableRecords([$here])
        ->callAction(TestAction::make('checkIn')->table($here))
        ->callAction(TestAction::make('writeInGuest')->table(), data: ['name' => 'Big Steve']);

    expect($here->fresh()->checked_in_at)->not->toBeNull()
        ->and($jam->attendances()->whereNotNull('checked_in_at')->count())->toBe(2);
});

it('brings back rubbed-out sets and songs', function (): void {
    $jam = Jam::factory()->create();
    $set = Set::factory()->for($jam)->create();
    $song = SetSong::factory()->for(Set::factory()->for($jam))->create();
    $set->delete();
    $song->delete();

    Livewire::test(SetsRelationManager::class, ['ownerRecord' => $jam, 'pageClass' => EditJam::class])
        ->filterTable('trashed', true)
        ->callAction(TestAction::make('bringBack')->table($set));
    Livewire::test(SetSongsRelationManager::class, ['ownerRecord' => $jam, 'pageClass' => EditJam::class])
        ->filterTable('trashed', true)
        ->callAction(TestAction::make('bringBack')->table($song));

    expect($set->fresh()->trashed())->toBeFalse()
        ->and($song->fresh()->trashed())->toBeFalse();
});

it('starts, edits and rubs out sets for anyone, at any time', function (): void {
    $jam = Jam::factory()->finished()->create();
    $jo = User::factory()->create();
    $jo->person->update(['name' => 'Jo']);
    $priya = User::factory()->create();
    $song = Song::factory()->create(['title' => 'Valerie']);
    $page = ['ownerRecord' => $jam, 'pageClass' => EditJam::class];

    Livewire::test(SetsRelationManager::class, $page)
        ->callAction(TestAction::make('newSet')->table(), data: ['owner_person_id' => $jo->person->id, 'name' => ''])
        ->assertHasNoFormErrors();

    $set = Set::query()->where('jam_id', $jam->id)->sole();
    expect($set->name)->toBe("Jo's set")->and($set->owner_person_id)->toBe($jo->person->id);

    Livewire::test(SetsRelationManager::class, $page)
        ->callAction(TestAction::make('edit')->table($set), data: ['name' => 'Late set', 'owner_person_id' => $priya->person->id, 'is_taking_names' => false])
        ->callAction(TestAction::make('addSong')->table($set), data: ['song_id' => $song->id]);

    $set->refresh();
    expect($set->name)->toBe('Late set')
        ->and($set->owner_person_id)->toBe($priya->person->id)
        ->and($set->is_taking_names)->toBeFalse()
        ->and($set->setSongs()->sole()->song_id)->toBe($song->id);

    Livewire::test(SetsRelationManager::class, $page)->callAction(TestAction::make('rubOut')->table($set));
    expect($set->fresh()->trashed())->toBeTrue();
});

it('chooses who plays, keeping someone on clashing parts with a note', function (): void {
    $drums = Part::query()->where('key', 'drums')->valueOrFail('id');
    $vocals = Part::query()->where('key', 'vocals')->valueOrFail('id');
    DB::table('part_conflicts')->insert(['part_id' => $drums, 'conflicting_part_id' => $vocals]);
    $jam = Jam::factory()->create();
    $setSong = SetSong::factory()->for(Set::factory()->for($jam))->create();
    $drumsSlot = Slot::factory()->for($setSong)->forPart('drums')->free()->create(['position' => 1]);
    $vocalsSlot = Slot::factory()->for($setSong)->forPart('vocals')->free()->create(['position' => 2]);
    $jo = User::factory()->create();
    $jo->person->update(['name' => 'Jo']);

    Livewire::test(SetSongsRelationManager::class, ['ownerRecord' => $jam, 'pageClass' => EditJam::class])
        ->callAction(TestAction::make('whoPlays')->table($setSong), data: ["slot_{$drumsSlot->id}" => $jo->person->id, "slot_{$vocalsSlot->id}" => $jo->person->id])
        ->assertHasNoFormErrors();

    expect($drumsSlot->fresh()->person_id)->toBe($jo->person->id)
        ->and($vocalsSlot->fresh()->person_id)->toBe($jo->person->id);

    Livewire::test(SetSongsRelationManager::class, ['ownerRecord' => $jam, 'pageClass' => EditJam::class])
        ->callAction(TestAction::make('whoPlays')->table($setSong), data: ["slot_{$drumsSlot->id}" => null, "slot_{$vocalsSlot->id}" => $jo->person->id]);

    expect($drumsSlot->fresh()->person_id)->toBeNull();
});

it('adds songs and parts, and takes parts and songs off', function (): void {
    $jam = Jam::factory()->create();
    $set = Set::factory()->for($jam)->create();
    $song = Song::factory()->create();
    $page = ['ownerRecord' => $jam, 'pageClass' => EditJam::class];

    Livewire::test(SetSongsRelationManager::class, $page)
        ->callAction(TestAction::make('addSong')->table(), data: ['set_id' => $set->id, 'song_id' => $song->id]);
    $setSong = SetSong::query()->where('set_id', $set->id)->sole();
    $before = $setSong->slots()->count();
    $keys = Part::query()->where('key', 'keys')->sole();

    Livewire::test(SetSongsRelationManager::class, $page)
        ->callAction(TestAction::make('addPart')->table($setSong), data: ['part_id' => $keys->id]);
    $added = $setSong->slots()->where('part_id', $keys->id)->latest('id')->firstOrFail();
    expect($setSong->slots()->count())->toBe($before + 1);

    Livewire::test(SetSongsRelationManager::class, $page)
        ->callAction(TestAction::make('takePartOff')->table($setSong), data: ['slot_id' => $added->id])
        ->callAction(TestAction::make('rubOut')->table($setSong));

    expect($added->fresh()->trashed())->toBeTrue()
        ->and($setSong->fresh()->trashed())->toBeTrue();
});

it('keeps the back office to admins', function (): void {
    $this->actingAs(User::factory()->create())->get(route('filament.admin.resources.jams.index'))->assertForbidden();
});

it('adds a new jam through the app’s action, named after its weekday and hosted by whoever is picked', function (): void {
    $host = User::factory()->create(['name' => 'Sofie Wren']);
    $venue = Venue::factory()->create();

    Livewire::test(ListJams::class)
        ->callAction('create', data: ['starts_on' => '2027-02-05', 'start_time' => '19:30', 'venue_id' => $venue->id, 'host_person_id' => $host->person->id])
        ->assertHasNoFormErrors();

    $jam = Jam::query()->latest('id')->first();
    expect($jam->name)->toBe('Friday jam')
        ->and($jam->starts_on->toDateString())->toBe('2027-02-05')
        ->and($jam->venue_id)->toBe($venue->id)
        ->and($jam->host_person_id)->toBe($host->person->id)
        ->and($jam->is_taking_names)->toBeTrue();
});

it('moves sets earlier and later in the running order, on any day', function (): void {
    $jam = Jam::factory()->create(['starts_on' => now()->addWeek()]);
    $first = Set::factory()->for($jam)->create(['position' => 1, 'name' => 'Soul corner']);
    $second = Set::factory()->for($jam)->create(['position' => 2]);
    $third = Set::factory()->for($jam)->create(['position' => 3]);

    Livewire::test(SetsRelationManager::class, ['ownerRecord' => $jam, 'pageClass' => EditJam::class])
        ->assertActionHidden(TestAction::make('moveEarlier')->table($first))
        ->callAction(TestAction::make('moveLater')->table($first))
        ->assertNotified('Moved Soul corner later');

    expect([$first->fresh()->running_order, $second->fresh()->running_order, $third->fresh()->running_order])->toBe([2, 1, 3]);

    Livewire::test(SetsRelationManager::class, ['ownerRecord' => $jam, 'pageClass' => EditJam::class])
        ->callAction(TestAction::make('moveEarlier')->table($third));

    expect([$first->fresh()->running_order, $third->fresh()->running_order])->toBe([3, 2]);
});

it('sets a member’s answer to "Are you going?" and changes it', function (): void {
    $jam = Jam::factory()->create(['starts_on' => now()->addWeek()]);
    $sofie = User::factory()->create(['name' => 'Sofie Wren']);
    $sofie->person->update(['name' => 'Sofie Wren']);

    Livewire::test(AttendancesRelationManager::class, ['ownerRecord' => $jam, 'pageClass' => EditJam::class])
        ->callAction(TestAction::make('setAnswer')->table(), data: ['person_id' => $sofie->person->id, 'status' => 'coming'])
        ->assertNotified('Sofie Wren: Going');

    $attendance = Attendance::query()->where('jam_id', $jam->id)->where('person_id', $sofie->person->id)->sole();
    expect($attendance->status)->toBe(AttendanceStatus::Coming);

    Livewire::test(AttendancesRelationManager::class, ['ownerRecord' => $jam, 'pageClass' => EditJam::class])
        ->callAction(TestAction::make('changeAnswer')->table($attendance), data: ['status' => 'not_coming']);

    expect($attendance->fresh()->status)->toBe(AttendanceStatus::NotComing);
});

it('only lets admins answer for someone else', function (): void {
    $jam = Jam::factory()->create(['starts_on' => now()->addWeek()]);
    $member = User::factory()->create();

    expect(fn () => app(SetAttendance::class)->handle($member, $jam, AttendanceStatus::Coming, for: User::factory()->create()->person))
        ->toThrow(AuthorizationException::class);
});
