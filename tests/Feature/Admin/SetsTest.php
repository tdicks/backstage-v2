<?php

use App\Filament\Resources\Jams\Pages\EditJam;
use App\Filament\Resources\Jams\RelationManagers\SetSongsRelationManager;
use App\Filament\Resources\Sets\Pages\ManageSets;
use App\Filament\Resources\Sets\Pages\ViewSet;
use App\Filament\Resources\Sets\RelationManagers\SongsRelationManager;
use App\Models\Jam;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Song;
use App\Models\User;
use Filament\Actions\Testing\TestAction;
use Livewire\Livewire;

beforeEach(function (): void {
    $this->actingAs(User::factory()->admin()->create());
});

function memberNamed(string $name): Person
{
    $user = User::factory()->create(['name' => $name]);
    $user->person->forceFill(['name' => $name])->save();

    return $user->person;
}

it('lists scheduled, planned, past and deleted sets, including planned sets the admin isn’t on', function (): void {
    $scheduled = Set::factory()->for(Jam::factory())->create(['name' => 'Soul corner']);
    $planned = Set::factory()->create(['jam_id' => null, 'name' => 'Pop punk', 'owner_person_id' => memberNamed('Sofie Wren')->id]);
    $past = Set::factory()->for(Jam::factory()->finished())->create(['name' => 'Funk hour']);
    $deleted = Set::factory()->for(Jam::factory())->create(['name' => 'Gone']);
    $deleted->delete();

    Livewire::test(ManageSets::class)
        ->assertCanSeeTableRecords([$scheduled])
        ->set('activeTab', 'planned')->assertCanSeeTableRecords([$planned])->assertCanNotSeeTableRecords([$scheduled])
        ->set('activeTab', 'past')->assertCanSeeTableRecords([$past])
        ->set('activeTab', 'deleted')->assertCanSeeTableRecords([$deleted]);
});

it('edits a planned set: name, about, who runs it and looking for performers', function (): void {
    $set = Set::factory()->create(['jam_id' => null, 'name' => 'Pop punk', 'owner_person_id' => memberNamed('Sofie Wren')->id]);
    $ana = memberNamed('Ana Ruiz');

    Livewire::test(ManageSets::class)
        ->set('activeTab', 'planned')
        ->callAction(TestAction::make('edit')->table($set), data: [
            'name' => 'Pop punk night',
            'description' => 'Fast and loud.',
            'owner_person_id' => $ana->id,
            'is_taking_names' => true,
            'is_looking_for_performers' => true,
        ])
        ->assertNotified('Saved');

    $set->refresh();
    expect($set->name)->toBe('Pop punk night')
        ->and($set->description)->toBe('Fast and loud.')
        ->and($set->owner_person_id)->toBe($ana->id)
        ->and($set->is_looking_for_performers)->toBeTrue();
});

it('aims a scheduled set at a time', function (): void {
    $set = Set::factory()->for(Jam::factory())->create();

    Livewire::test(ManageSets::class)
        ->callAction(TestAction::make('edit')->table($set), data: ['name' => $set->name, 'owner_person_id' => $set->owner_person_id, 'is_taking_names' => true, 'is_featured' => false, 'aimed_at' => '21:30'])
        ->assertNotified('Saved');

    expect(substr((string) $set->fresh()->aimed_at, 0, 5))->toBe('21:30');
});

it('sets the collaborators on a planned set the admin isn’t on', function (): void {
    $set = Set::factory()->create(['jam_id' => null]);
    $leaving = memberNamed('Lee Morgan');
    $set->collaborators()->attach($leaving->id);
    $joining = memberNamed('Ana Ruiz');

    Livewire::test(ManageSets::class)
        ->set('activeTab', 'planned')
        ->callAction(TestAction::make('collaborators')->table($set), data: ['person_ids' => [$joining->id]])
        ->assertNotified('Saved');

    expect($set->fresh()->collaborators->pluck('name')->all())->toBe(['Ana Ruiz']);
});

it('moves a set to another jam, and off its jam to planned', function (): void {
    $set = Set::factory()->for(Jam::factory()->create(['name' => 'Friday jam']))->create(['name' => 'Soul corner']);
    $other = Jam::factory()->create(['name' => 'Spring jam']);

    Livewire::test(ManageSets::class)
        ->callAction(TestAction::make('move')->table($set), data: ['jam_id' => $other->id])
        ->assertNotified('Moved Soul corner to Spring jam');

    expect($set->fresh()->jam_id)->toBe($other->id);

    Livewire::test(ManageSets::class)
        ->callAction(TestAction::make('move')->table($set), data: ['jam_id' => null])
        ->assertNotified('Soul corner is planned, not on a jam');

    expect($set->fresh()->jam_id)->toBeNull();
});

it('deletes a set and brings it back', function (): void {
    $set = Set::factory()->for(Jam::factory())->create();

    Livewire::test(ManageSets::class)->callAction(TestAction::make('rubOut')->table($set));
    expect($set->fresh()->trashed())->toBeTrue();

    Livewire::test(ManageSets::class)->set('activeTab', 'deleted')->callAction(TestAction::make('bringBack')->table($set));
    expect($set->fresh()->trashed())->toBeFalse();
});

it('opens a planned set’s page, adds a song, and moves and notes the songs', function (): void {
    $set = Set::factory()->create(['jam_id' => null, 'name' => 'Pop punk']);
    $first = SetSong::factory()->for($set)->create(['position' => 1]);
    $second = SetSong::factory()->for($set)->create(['position' => 2]);
    $song = Song::factory()->create(['title' => 'Basket Case']);

    $this->get(route('filament.admin.resources.sets.view', $set))->assertOk()->assertSee('Pop punk')->assertSee('Planned, not on a jam');

    $songs = fn () => Livewire::test(SongsRelationManager::class, ['ownerRecord' => $set, 'pageClass' => ViewSet::class]);

    $songs()->callAction(TestAction::make('addSong')->table(), data: ['song_id' => $song->id])->assertNotified('Added Basket Case to Pop punk');
    $songs()->callAction(TestAction::make('moveUp')->table($second));
    $songs()->callAction(TestAction::make('note')->table($first), data: ['note' => 'Capo 2'])->assertNotified('Saved');

    expect($set->setSongs()->orderBy('position')->pluck('id')->take(2)->all())->toBe([$second->id, $first->id])
        ->and($first->fresh()->notes)->toBe('Capo 2')
        ->and($set->setSongs()->where('song_id', $song->id)->exists())->toBeTrue();

    $songs()->assertActionHidden(TestAction::make('markPlayed')->table($first));
});

it('ticks songs off on a jam’s Songs tab, after the night too', function (): void {
    $jam = Jam::factory()->finished()->create();
    $set = Set::factory()->for($jam)->create();
    $setSong = SetSong::factory()->for($set)->create();

    Livewire::test(SetSongsRelationManager::class, ['ownerRecord' => $jam, 'pageClass' => EditJam::class])
        ->callAction(TestAction::make('markPlayed')->table($setSong));
    expect($setSong->fresh()->played_at)->not->toBeNull();

    Livewire::test(SetSongsRelationManager::class, ['ownerRecord' => $jam, 'pageClass' => EditJam::class])
        ->callAction(TestAction::make('markNotPlayed')->table($setSong));
    expect($setSong->fresh()->played_at)->toBeNull();
});
