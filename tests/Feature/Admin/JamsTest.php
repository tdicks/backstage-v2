<?php

use App\Enums\JamStatus;
use App\Filament\Resources\Jams\Pages\EditJam;
use App\Filament\Resources\Jams\Pages\ListJams;
use App\Filament\Resources\Jams\RelationManagers\AttendancesRelationManager;
use App\Filament\Resources\Jams\RelationManagers\SetSongsRelationManager;
use App\Filament\Resources\Jams\RelationManagers\SetsRelationManager;
use App\Models\Attendance;
use App\Models\Jam;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\User;
use App\Models\Venue;
use Filament\Actions\Testing\TestAction;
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
        ->fillForm(['name' => 'Christmas jam', 'start_time' => '20:30', 'venue_id' => $venue->id])
        ->call('save')
        ->assertHasNoFormErrors();

    expect($jam->fresh())
        ->name->toBe('Christmas jam')
        ->startTimeForPeople()->toBe('20:30')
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

it('keeps the back office to admins', function (): void {
    $this->actingAs(User::factory()->create())->get(route('filament.admin.resources.jams.index'))->assertForbidden();
});
