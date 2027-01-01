<?php

use App\Models\Jam;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\SlotInterest;
use App\Models\User;

function interestedMember(string $name): User
{
    $user = User::factory()->create();
    $user->person->update(['name' => $name]);

    return $user;
}

/**
 * Bass and drums on a song in Priya's set, at a jam taking names: Jo on bass, drums free.
 *
 * @return array{0: Slot, 1: Slot, 2: User}
 */
function bassAndDrums(): array
{
    $priya = interestedMember('Priya');
    $jo = interestedMember('Jo');
    $set = Set::factory()->create(['owner_person_id' => $priya->person->id]);
    $song = SetSong::factory()->for($set)->create();
    $bass = Slot::factory()->for($song)->forPart('bass')->takenBy($jo->person)->create(['position' => 1]);
    $drums = Slot::factory()->for($song)->forPart('drums')->create(['position' => 2]);

    return [$bass, $drums, $jo];
}

describe('interested in a part (agreed 2026-12-21, refreshed 2027-01-01)', function (): void {
    it('says you are interested in a taken or free part, and everyone sees who, without changing the part', function (): void {
        [$bass, $drums] = bassAndDrums();
        $sam = interestedMember('Sam');
        $lee = interestedMember('Lee');

        $this->actingAs($sam)->postJson(route('api.v1.slots.interest.store', $bass))
            ->assertOk()
            ->assertJsonPath('data.person.name', 'Jo')
            ->assertJsonPath('data.interested.0.kind', 'you')
            ->assertJsonPath('data.version', $bass->version);
        $this->actingAs($sam)->postJson(route('api.v1.slots.interest.store', $drums))->assertOk();
        $this->actingAs($sam)->postJson(route('api.v1.slots.interest.store', $drums))->assertOk();

        $this->actingAs($lee)->getJson(route('api.v1.jams.show', $bass->setSong->set->jam))
            ->assertJsonPath('data.sets.0.songs.0.slots.0.interested.0.name', 'Sam')
            ->assertJsonPath('data.sets.0.songs.0.slots.1.interested.0.name', 'Sam')
            ->assertJsonPath('data.sets.0.songs.0.slots.1.person', null);
        expect(SlotInterest::query()->count())->toBe(2);
    });

    it('takes it back with Not interested now', function (): void {
        [, $drums] = bassAndDrums();
        $sam = interestedMember('Sam');
        SlotInterest::factory()->for($drums)->create(['person_id' => $sam->person->id]);

        $this->actingAs($sam)->deleteJson(route('api.v1.slots.interest.destroy', $drums))
            ->assertOk()
            ->assertJsonPath('data.interested', []);
    });

    it('clears your interest when you take the part', function (): void {
        [, $drums] = bassAndDrums();
        $sam = interestedMember('Sam');
        $lee = interestedMember('Lee');
        SlotInterest::factory()->for($drums)->create(['person_id' => $sam->person->id]);
        SlotInterest::factory()->for($drums)->create(['person_id' => $lee->person->id]);

        $this->actingAs($sam)->postJson(route('api.v1.slots.sign-up', $drums), ['version' => $drums->version])
            ->assertOk()
            ->assertJsonPath('data.interested.0.name', 'Lee')
            ->assertJsonCount(1, 'data.interested');
        expect(SlotInterest::query()->pluck('person_id')->all())->toBe([$lee->person->id]);
    });

    it('never lists the person on the part as interested in it', function (): void {
        [$bass, , $jo] = bassAndDrums();
        SlotInterest::factory()->for($bass)->create(['person_id' => $jo->person->id]);

        $this->actingAs(interestedMember('Sam'))->getJson(route('api.v1.jams.show', $bass->setSong->set->jam))
            ->assertJsonPath('data.sets.0.songs.0.slots.0.interested', []);
    });

    it('offers it to members on parts that are not theirs, while the set takes names', function (): void {
        [$bass, $drums, $jo] = bassAndDrums();
        $sam = interestedMember('Sam');
        $jam = $bass->setSong->set->jam;

        $this->actingAs($sam)->getJson(route('api.v1.jams.show', $jam))
            ->assertJsonPath('data.sets.0.songs.0.slots.0.abilities.show_interest', true)
            ->assertJsonPath('data.sets.0.songs.0.slots.1.abilities.show_interest', true);
        $this->actingAs($jo)->getJson(route('api.v1.jams.show', $jam))
            ->assertJsonPath('data.sets.0.songs.0.slots.0.abilities.show_interest', false);
        $this->actingAs($jo)->postJson(route('api.v1.slots.interest.store', $bass))->assertForbidden();

        $jam->update(['is_taking_names' => false]);
        $this->actingAs($sam)->postJson(route('api.v1.slots.interest.store', $drums))
            ->assertForbidden()
            ->assertJsonPath('message', 'Sign-ups are closed on this set.');
    });

    it('is not offered on a planned set you could not sign up to', function (): void {
        $set = Set::factory()->create(['jam_id' => null]);
        $drums = Slot::factory()->for(SetSong::factory()->for($set))->forPart('drums')->create();

        $this->actingAs(interestedMember('Sam'))->postJson(route('api.v1.slots.interest.store', $drums))->assertForbidden();

        $set->update(['is_looking_for_performers' => true]);
        $this->actingAs(interestedMember('Lee'))->postJson(route('api.v1.slots.interest.store', $drums))->assertOk();
    });
});
