<?php

use App\Filament\Resources\Asks\Pages\ManageSlotAsks;
use App\Filament\Resources\Asks\Pages\ManageSwapAsks;
use App\Models\Jam;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\SlotAsk;
use App\Models\SwapAsk;
use App\Models\User;
use Filament\Actions\Testing\TestAction;
use Livewire\Livewire;

beforeEach(function (): void {
    $this->actingAs(User::factory()->admin()->create());
});

function slotOn(Set $set, ?Person $person = null): Slot
{
    return Slot::factory()->for(SetSong::factory()->for($set))->create(['person_id' => $person?->id]);
}

it('lists asks for a part still waiting for an answer, and cancels one', function (): void {
    $set = Set::factory()->for(Jam::factory())->create();
    $holder = Person::factory()->account()->create();
    $open = SwapAsk::factory()->create(['slot_id' => slotOn($set, $holder)->id]);
    $withdrawn = SwapAsk::factory()->withdrawn()->create(['slot_id' => slotOn($set, $holder)->id]);
    $accepted = SwapAsk::factory()->create(['slot_id' => slotOn($set, $holder)->id, 'accepted_at' => now()]);
    $onAFinishedJam = SwapAsk::factory()->create(['slot_id' => slotOn(Set::factory()->for(Jam::factory()->finished())->create(), $holder)->id]);
    $moved = SwapAsk::factory()->create(['slot_id' => slotOn($set, $holder)->id]);
    $moved->slot->forceFill(['person_id' => Person::factory()->account()->create()->id])->save();

    Livewire::test(ManageSwapAsks::class)
        ->assertCanSeeTableRecords([$open])
        ->assertCanNotSeeTableRecords([$withdrawn, $accepted, $onAFinishedJam, $moved])
        ->callAction(TestAction::make('cancel')->table($open))
        ->assertNotified("Cancelled {$open->person->name}’s ask");

    expect($open->fresh()->trashed())->toBeTrue();
});

it('lists asks to play still waiting for "I’m in", and stops asking', function (): void {
    $set = Set::factory()->for(Jam::factory())->create();
    $open = SlotAsk::factory()->create(['slot_id' => slotOn($set)->id]);
    $taken = SlotAsk::factory()->create(['slot_id' => slotOn($set, Person::factory()->account()->create())->id]);

    Livewire::test(ManageSlotAsks::class)
        ->assertCanSeeTableRecords([$open])
        ->assertCanNotSeeTableRecords([$taken])
        ->callAction(TestAction::make('cancel')->table($open))
        ->assertNotified("Stopped asking {$open->person->name}");

    expect($open->fresh()->trashed())->toBeTrue();
});

it('keeps the ask lists to admins', function (): void {
    $this->actingAs(User::factory()->create());

    $this->get(ManageSwapAsks::getUrl())->assertForbidden();
});

it('titles the ask lists in sentence case', function (): void {
    $this->get(ManageSwapAsks::getUrl())->assertSee('Asks for a part')->assertDontSee('Asks For A Part');
    $this->get(ManageSlotAsks::getUrl())->assertSee('Asks to play')->assertDontSee('Asks To Play');
});
