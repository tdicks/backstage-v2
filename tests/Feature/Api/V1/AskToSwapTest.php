<?php

use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\SlotAsk;
use App\Models\SwapAsk;
use App\Models\User;

function swapper(string $name): User
{
    $user = User::factory()->create();
    $user->person->update(['name' => $name]);

    return $user;
}

/**
 * Jo on bass in Priya's set, at a jam taking names.
 *
 * @return array{0: Slot, 1: User, 2: User}
 */
function josBass(): array
{
    $priya = swapper('Priya');
    $jo = swapper('Jo');
    $set = Set::factory()->create(['owner_person_id' => $priya->person->id]);
    $slot = Slot::factory()->for(SetSong::factory()->for($set))->forPart('bass')->takenBy($jo->person)->create(['position' => 1]);

    return [$slot, $jo, $priya];
}

describe('asking for a part', function (): void {
    it('asks the holder without changing the sheet, and only the asker, holder and runners see it', function (): void {
        [$slot, $jo, $priya] = josBass();
        $sam = swapper('Sam');

        $this->actingAs($sam)->postJson(route('api.v1.slots.swap-asks.store', $slot))
            ->assertOk()
            ->assertJsonPath('data.person.name', 'Jo')
            ->assertJsonPath('data.swap_asks.0.person.kind', 'you');

        $this->actingAs($jo)->getJson(route('api.v1.jams.show', $slot->setSong->set->jam))
            ->assertJsonPath('data.sets.0.songs.0.slots.0.swap_asks.0.person.name', 'Sam');
        $this->actingAs($priya)->getJson(route('api.v1.jams.show', $slot->setSong->set->jam))
            ->assertJsonPath('data.sets.0.songs.0.slots.0.swap_asks.0.person.name', 'Sam');
        $this->actingAs(swapper('Alex'))->getJson(route('api.v1.jams.show', $slot->setSong->set->jam))
            ->assertJsonPath('data.sets.0.songs.0.slots.0.swap_asks', [])
            ->assertJsonPath('data.sets.0.songs.0.slots.0.abilities.ask_to_swap', true);

        expect($slot->fresh()->person_id)->toBe($jo->person->id);
    });

    it('asking twice changes nothing', function (): void {
        [$slot] = josBass();
        $sam = swapper('Sam');

        $this->actingAs($sam)->postJson(route('api.v1.slots.swap-asks.store', $slot))->assertOk();
        $this->actingAs($sam)->postJson(route('api.v1.slots.swap-asks.store', $slot))->assertOk();

        expect(SwapAsk::query()->count())->toBe(1);
    });

    it("can't ask for a part that clashes, and says why on the sheet", function (): void {
        [$slot] = josBass();
        $sam = swapper('Sam');
        Slot::factory()->for($slot->setSong)->forPart('bass')->takenBy($sam->person)->create(['position' => 2]);

        $this->actingAs($sam)->getJson(route('api.v1.jams.show', $slot->setSong->set->jam))
            ->assertJsonPath('data.sets.0.songs.0.slots.0.abilities.ask_to_swap', false)
            ->assertJsonPath('data.sets.0.songs.0.slots.0.ask_to_swap_refusal', "You're already down for Bass on this song.");
        $this->actingAs($sam)->postJson(route('api.v1.slots.swap-asks.store', $slot))->assertForbidden();
    });

    it("can't ask a guest, and says who runs the set", function (): void {
        [$slot] = josBass();
        $slot->forceFill(['person_id' => Person::factory()->guest()->create(['name' => 'Dave'])->id])->save();

        $this->actingAs(swapper('Sam'))->postJson(route('api.v1.slots.swap-asks.store', $slot))
            ->assertForbidden()
            ->assertJsonPath('message', 'Dave was written in as a guest, so can\'t be asked. Priya runs this set.');
    });

    it("can't ask once sign-ups close or the set's played, and doesn't offer a reason", function (): void {
        [$slot] = josBass();
        $sam = swapper('Sam');
        $slot->setSong->set->update(['is_taking_names' => false]);

        $this->actingAs($sam)->postJson(route('api.v1.slots.swap-asks.store', $slot))
            ->assertForbidden()
            ->assertJsonPath('message', 'Sign-ups are closed on this set.');
        $this->actingAs($sam)->getJson(route('api.v1.jams.show', $slot->setSong->set->jam))
            ->assertJsonPath('data.sets.0.songs.0.slots.0.ask_to_swap_refusal', null);
    });

    it('stops asking, with Undo', function (): void {
        [$slot] = josBass();
        $sam = swapper('Sam');
        $ask = SwapAsk::factory()->for($slot)->create(['person_id' => $sam->person->id]);

        $this->actingAs($sam)->deleteJson(route('api.v1.swap-asks.destroy', $ask))->assertOk()->assertJsonPath('data.swap_asks', []);
        $this->actingAs($sam)->postJson(route('api.v1.swap-asks.restore', $ask))->assertOk()->assertJsonPath('data.swap_asks.0.id', $ask->id);
    });

    it("won't let someone else stop your ask", function (): void {
        [$slot, $jo] = josBass();
        $ask = SwapAsk::factory()->for($slot)->create(['person_id' => swapper('Sam')->person->id]);

        $this->actingAs($jo)->deleteJson(route('api.v1.swap-asks.destroy', $ask))->assertForbidden();
    });
});

describe('answering', function (): void {
    it('lets the holder give the part to the person they choose, dropping the other asks', function (): void {
        [$slot, $jo] = josBass();
        $sam = SwapAsk::factory()->for($slot)->create(['person_id' => swapper('Sam')->person->id]);
        $alex = SwapAsk::factory()->for($slot)->create(['person_id' => swapper('Alex')->person->id]);
        SlotAsk::factory()->for($slot)->create(['person_id' => swapper('Rob')->person->id]);

        $this->actingAs($jo)->postJson(route('api.v1.swap-asks.accept', $alex))
            ->assertOk()
            ->assertJsonPath('data.person.name', 'Alex')
            ->assertJsonPath('data.swap_asks', [])
            ->assertJsonPath('data.asks', []);

        expect($sam->fresh()->trashed())->toBeTrue()
            ->and($alex->fresh()->accepted_at)->not->toBeNull()
            ->and(SlotAsk::query()->count())->toBe(0);
    });

    it('only the holder answers', function (): void {
        [$slot, , $priya] = josBass();
        $ask = SwapAsk::factory()->for($slot)->create(['person_id' => swapper('Sam')->person->id]);

        $this->actingAs($priya)->postJson(route('api.v1.swap-asks.accept', $ask))
            ->assertForbidden()
            ->assertJsonPath('message', "You weren't asked for this.");
    });

    it('takes the part back with Undo while the asker is still on it', function (): void {
        [$slot, $jo] = josBass();
        $ask = SwapAsk::factory()->for($slot)->create(['person_id' => swapper('Sam')->person->id]);

        $this->actingAs($jo)->postJson(route('api.v1.swap-asks.accept', $ask))->assertOk();
        $this->actingAs($jo)->postJson(route('api.v1.swap-asks.take-back', $ask))
            ->assertOk()
            ->assertJsonPath('data.person.kind', 'you')
            ->assertJsonPath('data.swap_asks.0.person.name', 'Sam');
    });

    it('keeps it, with Undo', function (): void {
        [$slot, $jo] = josBass();
        $ask = SwapAsk::factory()->for($slot)->create(['person_id' => swapper('Sam')->person->id]);

        $this->actingAs($jo)->postJson(route('api.v1.swap-asks.decline', $ask))->assertOk()->assertJsonPath('data.swap_asks', []);
        $this->actingAs($jo)->postJson(route('api.v1.swap-asks.restore', $ask))->assertOk()->assertJsonPath('data.swap_asks.0.id', $ask->id);
    });

    it('answers 409 when the part changed hands first, and the old ask no longer counts', function (): void {
        [$slot, $jo, $priya] = josBass();
        $ask = SwapAsk::factory()->for($slot)->create(['person_id' => swapper('Sam')->person->id]);

        $this->actingAs($priya)->postJson(route('api.v1.slots.take-name-off', $slot), ['version' => 1])->assertOk();
        $this->actingAs($priya)->postJson(route('api.v1.slots.put-on', $slot), ['version' => 2, 'person_id' => $jo->person->id])
            ->assertOk()
            ->assertJsonPath('data.swap_asks', []);

        $this->actingAs($jo)->postJson(route('api.v1.swap-asks.accept', $ask))
            ->assertConflict()
            ->assertJsonPath('data.person.name', 'Jo');
    });

    it("won't hand over a part that clashes with the asker's", function (): void {
        [$slot, $jo] = josBass();
        $sam = swapper('Sam');
        $ask = SwapAsk::factory()->for($slot)->create(['person_id' => $sam->person->id]);
        Slot::factory()->for($slot->setSong)->forPart('bass')->takenBy($sam->person)->create();

        $this->actingAs($jo)->postJson(route('api.v1.swap-asks.accept', $ask))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['ask' => "Sam's already down for Bass on this song."]);
    });

    it('lasts until the set is played', function (): void {
        [$slot, $jo] = josBass();
        $ask = SwapAsk::factory()->for($slot)->create(['person_id' => swapper('Sam')->person->id]);
        $slot->setSong->set->update(['is_taking_names' => false]);

        $this->actingAs($jo)->getJson(route('api.v1.jams.show', $slot->setSong->set->jam))
            ->assertJsonPath('data.sets.0.songs.0.slots.0.swap_asks.0.id', $ask->id);

        $slot->setSong->set->update(['played_at' => now()]);

        $this->actingAs($jo)->getJson(route('api.v1.jams.show', $slot->setSong->set->jam))
            ->assertJsonPath('data.sets.0.songs.0.slots.0.swap_asks', []);
        $this->actingAs($jo)->postJson(route('api.v1.swap-asks.accept', $ask))
            ->assertForbidden()
            ->assertJsonPath('message', 'This set has been played.');
    });
});
