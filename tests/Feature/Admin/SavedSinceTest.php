<?php

use App\Filament\Resources\Jams\Pages\EditJam;
use App\Filament\Resources\Jams\RelationManagers\SetsRelationManager;
use App\Filament\Resources\Parts\Pages\ManageParts;
use App\Filament\Resources\Songs\Pages\ManageSongs;
use App\Models\Jam;
use App\Models\Part;
use App\Models\Set;
use App\Models\Song;
use App\Models\User;
use Filament\Actions\Testing\TestAction;
use Livewire\Livewire;

beforeEach(function (): void {
    $this->actingAs(User::factory()->admin()->create());
});

it("won't save a jam over a change someone made after the form opened", function (): void {
    $jam = Jam::factory()->create(['name' => 'Friday jam']);
    $page = Livewire::test(EditJam::class, ['record' => $jam->id]);

    Jam::query()->whereKey($jam->id)->update(['name' => 'Saturday jam', 'version' => $jam->version + 1]);

    $page->fillForm(['name' => 'Christmas jam'])
        ->call('save')
        ->assertNotified('Someone saved this jam after you opened it');

    expect($jam->fresh()->name)->toBe('Saturday jam');
});

it("won't save a set over a change someone made after the form opened", function (): void {
    $jam = Jam::factory()->create();
    $set = Set::factory()->for($jam)->create(['name' => 'Soul corner']);
    $manager = Livewire::test(SetsRelationManager::class, ['ownerRecord' => $jam, 'pageClass' => EditJam::class])
        ->mountAction(TestAction::make('edit')->table($set));

    Set::query()->whereKey($set->id)->update(['name' => 'Funk hour', 'version' => $set->version + 1]);

    $manager->fillForm(['name' => 'Late soul'])
        ->callMountedAction()
        ->assertNotified('Someone saved this set after you opened it');

    expect($set->fresh()->name)->toBe('Funk hour');
});

it("won't save a song or a part over a change someone made after the form opened", function (): void {
    $song = Song::factory()->create(['title' => 'Valerie', 'updated_at' => now()->subMinute()]);
    $songs = Livewire::test(ManageSongs::class)->mountAction(TestAction::make('edit')->table($song));
    Song::query()->whereKey($song->id)->update(['title' => 'Valerie (live)', 'updated_at' => now()]);

    $songs->fillForm(['title' => 'Valerie!'])->callMountedAction()->assertNotified('Someone saved this song after you opened it');

    $part = Part::factory()->create(['name' => 'Fiddle', 'updated_at' => now()->subMinute()]);
    $parts = Livewire::test(ManageParts::class)->mountAction(TestAction::make('edit')->table($part));
    Part::query()->whereKey($part->id)->update(['short_name' => 'Fid', 'updated_at' => now()]);

    $parts->fillForm(['short_name' => 'Fdl'])->callMountedAction()->assertNotified('Someone saved this part after you opened it');

    expect($song->fresh()->title)->toBe('Valerie (live)')
        ->and($part->fresh()->short_name)->toBe('Fid');
});

it('saves as normal when nobody else has changed it', function (): void {
    $song = Song::factory()->create(['title' => 'Valerie', 'updated_at' => now()->subMinute()]);

    Livewire::test(ManageSongs::class)
        ->callAction(TestAction::make('edit')->table($song), data: ['title' => 'Valerie!'])
        ->assertHasNoFormErrors();

    expect($song->fresh()->title)->toBe('Valerie!');
});
