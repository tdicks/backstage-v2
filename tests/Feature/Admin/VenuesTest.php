<?php

use App\Actions\Venues\DeleteVenue;
use App\Filament\Resources\Venues\Pages\ManageVenues;
use App\Models\Jam;
use App\Models\User;
use App\Models\Venue;
use Filament\Actions\Testing\TestAction;
use Illuminate\Validation\ValidationException;
use Livewire\Livewire;

beforeEach(function (): void {
    $this->actingAs(User::factory()->admin()->create());
});

it('merges duplicate venues, moving their jams, deleted ones too', function (): void {
    $fox = Venue::factory()->create(['name' => 'The Fox', 'address' => null]);
    $foxPub = Venue::factory()->create(['name' => 'Fox pub', 'address' => '1 High St']);
    $jam = Jam::factory()->create(['venue_id' => $foxPub->id]);
    $gone = Jam::factory()->create(['venue_id' => $foxPub->id]);
    $gone->delete();

    Livewire::test(ManageVenues::class)
        ->callAction(TestAction::make('mergeInto')->table($foxPub), data: ['kept_venue_id' => $fox->id])
        ->assertNotified();

    expect($jam->fresh()->venue_id)->toBe($fox->id)
        ->and(Jam::withTrashed()->find($gone->id)->venue_id)->toBe($fox->id)
        ->and(Venue::query()->find($foxPub->id))->toBeNull()
        ->and($fox->fresh()->address)->toBe('1 High St');
});

it('deletes only venues no jam uses', function (): void {
    $unused = Venue::factory()->create();
    $used = Venue::factory()->create();
    Jam::factory()->create(['venue_id' => $used->id]);

    Livewire::test(ManageVenues::class)
        ->assertActionHidden(TestAction::make('delete')->table($used))
        ->callAction(TestAction::make('delete')->table($unused));

    expect(Venue::query()->find($unused->id))->toBeNull();
    expect(fn () => app(DeleteVenue::class)->handle(auth()->user(), $used))->toThrow(ValidationException::class);
});

it('fixes a name and address', function (): void {
    $venue = Venue::factory()->create(['name' => 'Fox']);

    Livewire::test(ManageVenues::class)
        ->callAction(TestAction::make('edit')->table($venue), data: ['name' => 'The Fox', 'address' => '1 High St']);

    expect($venue->fresh())->name->toBe('The Fox')->address->toBe('1 High St');
});

it('sets last orders at the bar on a venue, and on a new one', function (): void {
    $venue = Venue::factory()->create(['name' => 'Fox']);

    Livewire::test(ManageVenues::class)
        ->callAction(TestAction::make('edit')->table($venue), data: ['name' => 'Fox', 'last_orders_at' => '23:00'])
        ->assertHasNoActionErrors()
        ->callAction('create', data: ['name' => 'The Crown', 'last_orders_at' => '22:45'])
        ->assertHasNoActionErrors();

    expect($venue->fresh()->lastOrdersForPeople())->toBe('23:00')
        ->and(Venue::query()->where('name', 'The Crown')->sole()->lastOrdersForPeople())->toBe('22:45');
});
