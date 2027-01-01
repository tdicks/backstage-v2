<?php

use App\Enums\JamStatus;
use App\Models\Attendance;
use App\Models\Jam;
use App\Models\Notice;
use App\Models\Part;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\SlotAsk;
use App\Models\SlotInterest;
use App\Models\Song;
use App\Models\User;

/**
 * A free bass slot on Sam's set, at a jam taking names.
 *
 * @return array{0: Slot, 1: User}
 */
function samsBassSlot(array $slotState = []): array
{
    $sam = User::factory()->create();
    $sam->person->update(['name' => 'Sam']);
    $set = Set::factory()->create(['owner_person_id' => $sam->person->id]);
    $slot = Slot::factory()->for(SetSong::factory()->for($set))->forPart('bass')->create(['person_id' => null, ...$slotState]);

    return [$slot, $sam];
}

function member(string $name): User
{
    $user = User::factory()->create();
    $user->person->update(['name' => $name]);

    return $user;
}

describe('putting someone straight on', function (): void {
    it('puts a member on when it was agreed in person, and withdraws any asks', function (): void {
        [$slot, $sam] = samsBassSlot();
        $jo = member('Jo');
        SlotAsk::factory()->for($slot)->create(['person_id' => member('Priya')->person->id]);

        $this->actingAs($sam)->postJson(route('api.v1.slots.put-on', $slot), ['version' => 1, 'person_id' => $jo->person->id])
            ->assertOk()
            ->assertJsonPath('data.person.name', 'Jo')
            ->assertJsonPath('data.asks', []);

        expect(SlotAsk::query()->count())->toBe(0);
    });

    it('writes in a guest, and reuses the same guest on this jam', function (): void {
        [$slot, $sam] = samsBassSlot();
        $drums = Slot::factory()->for($slot->setSong)->forPart('drums')->create(['person_id' => null]);

        $this->actingAs($sam)->postJson(route('api.v1.slots.put-on', $slot), ['version' => 1, 'guest_name' => 'Dave'])
            ->assertOk()
            ->assertJsonPath('data.person.name', 'Dave')
            ->assertJsonPath('data.person.kind', 'guest');

        $other = Slot::factory()->for(SetSong::factory()->for($slot->setSong->set))->forPart('drums')->create(['person_id' => null]);
        $this->actingAs($sam)->postJson(route('api.v1.slots.put-on', $other), ['version' => 1, 'guest_name' => 'dave'])->assertOk();

        expect(Person::query()->whereNull('user_id')->where('name', 'Dave')->count())->toBe(1)
            ->and($drums->fresh()->person_id)->toBeNull();
    });

    it('checks a written-in guest in while the jam is on, so they can be picked again (agreed 2026-12-27)', function (): void {
        [$slot, $sam] = samsBassSlot();
        $jam = $slot->setSong->set->jam;
        $jam->forceFill(['status' => JamStatus::InSession, 'starts_on' => now()->toDateString()])->save();

        $this->actingAs($sam)->postJson(route('api.v1.slots.put-on', $slot), ['version' => 1, 'guest_name' => 'Big Steve'])->assertOk();

        $steve = Person::query()->guests()->where('name', 'Big Steve')->sole();
        $attendance = Attendance::query()->where('jam_id', $jam->id)->where('person_id', $steve->id)->sole();
        expect($attendance->checked_in_at)->not->toBeNull()
            ->and($attendance->status->value)->toBe('coming');
    });

    it('counts a guest written in before check-in opens as going, not here', function (): void {
        [$slot, $sam] = samsBassSlot();
        $jam = $slot->setSong->set->jam;

        $this->actingAs($sam)->postJson(route('api.v1.slots.put-on', $slot), ['version' => 1, 'guest_name' => 'Big Steve'])->assertOk();

        $attendance = Attendance::query()->where('jam_id', $jam->id)->sole();
        expect($attendance->checked_in_at)->toBeNull()
            ->and($attendance->status->value)->toBe('coming');
    });

    it('reuses a guest written in at the door when they are written in on a part', function (): void {
        [$slot, $sam] = samsBassSlot();
        $jam = $slot->setSong->set->jam;
        $jam->forceFill(['status' => JamStatus::InSession, 'starts_on' => now()->toDateString()])->save();
        $steve = Person::factory()->guest()->create(['name' => 'Big Steve']);
        Attendance::factory()->checkedIn()->create(['jam_id' => $jam->id, 'person_id' => $steve->id]);

        $this->actingAs($sam)->postJson(route('api.v1.slots.put-on', $slot), ['version' => 1, 'guest_name' => 'big steve'])
            ->assertOk()
            ->assertJsonPath('data.person.id', $steve->id);
    });

    it("won't put someone on a part that clashes with theirs on the song", function (): void {
        [$slot, $sam] = samsBassSlot();
        $jo = member('Jo');
        Slot::factory()->for($slot->setSong)->forPart('bass')->takenBy($jo->person)->create();

        $this->actingAs($sam)->postJson(route('api.v1.slots.put-on', $slot), ['version' => 1, 'person_id' => $jo->person->id])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['person_id' => "Jo's already down for Bass on this song."]);
    });

    it('answers 409 with the slot as it is now when it changed first', function (): void {
        [$slot, $sam] = samsBassSlot(['version' => 2]);

        $this->actingAs($sam)->postJson(route('api.v1.slots.put-on', $slot), ['version' => 1, 'person_id' => member('Jo')->person->id])
            ->assertConflict()
            ->assertJsonPath('data.version', 2);
    });

    it('lets the people running the set take someone off, but nobody else', function (): void {
        [$slot, $sam] = samsBassSlot();
        $slot->forceFill(['person_id' => member('Jo')->person->id])->save();

        $this->actingAs(member('Priya'))->postJson(route('api.v1.slots.take-name-off', $slot), ['version' => 2])
            ->assertForbidden()
            ->assertJsonPath('message', "That's not your name.");

        $this->actingAs($sam)->postJson(route('api.v1.slots.take-name-off', $slot), ['version' => 2])
            ->assertOk()
            ->assertJsonPath('data.person', null);
    });

    it("doesn't let people outside the set choose who plays", function (): void {
        [$slot] = samsBassSlot();
        $stranger = member('Priya');

        $this->actingAs($stranger)->postJson(route('api.v1.slots.put-on', $slot), ['version' => 1, 'person_id' => $stranger->person->id])
            ->assertForbidden()
            ->assertJsonPath('message', 'Only the people running this set can choose who plays.');
        $this->actingAs($stranger)->postJson(route('api.v1.slots.asks.store', $slot), ['person_id' => $stranger->person->id])->assertForbidden();
        $this->actingAs($stranger)->getJson(route('api.v1.slots.picks', $slot))->assertForbidden();
    });
});

describe('asking', function (): void {
    it('asks several members, holds the part, and the first to say yes gets it', function (): void {
        [$slot, $sam] = samsBassSlot();
        $jo = member('Jo');
        $priya = member('Priya');

        $this->actingAs($sam)->postJson(route('api.v1.slots.asks.store', $slot), ['person_id' => $jo->person->id])->assertOk();
        $this->actingAs($sam)->postJson(route('api.v1.slots.asks.store', $slot), ['person_id' => $priya->person->id])
            ->assertOk()
            ->assertJsonPath('data.asks.*.person.name', ['Jo', 'Priya'])
            ->assertJsonPath('data.asks.0.asked_by.kind', 'you')
            ->assertJsonPath('data.person', null);

        $this->actingAs(member('Alex'))->postJson(route('api.v1.slots.sign-up', $slot), ['version' => 3])
            ->assertForbidden()
            ->assertJsonPath('message', 'This part is being held for Jo and Priya.');

        [$joAsk, $priyaAsk] = SlotAsk::query()->oldest('id')->get();

        $this->actingAs($priya)->postJson(route('api.v1.slot-asks.accept', $priyaAsk))
            ->assertOk()
            ->assertJsonPath('data.person.kind', 'you')
            ->assertJsonPath('data.asks', []);

        $this->actingAs($jo)->postJson(route('api.v1.slot-asks.accept', $joAsk))
            ->assertConflict()
            ->assertJsonPath('message', 'Priya got there first.')
            ->assertJsonPath('data.person.name', 'Priya');
    });

    it('shows the person asked who asked them', function (): void {
        [$slot, $sam] = samsBassSlot();
        $jo = member('Jo');
        SlotAsk::factory()->for($slot)->create(['person_id' => $jo->person->id, 'asked_by_person_id' => $sam->person->id]);

        $this->actingAs($jo)->getJson(route('api.v1.jams.show', $slot->setSong->set->jam_id))
            ->assertJsonPath('data.sets.0.songs.0.slots.0.asks.0.person.kind', 'you')
            ->assertJsonPath('data.sets.0.songs.0.slots.0.asks.0.asked_by.name', 'Sam')
            ->assertJsonPath('data.sets.0.songs.0.slots.0.abilities.sign_up', false);
    });

    it('lets the person asked say not this time', function (): void {
        [$slot] = samsBassSlot();
        $jo = member('Jo');
        $ask = SlotAsk::factory()->for($slot)->create(['person_id' => $jo->person->id]);

        $this->actingAs(member('Priya'))->postJson(route('api.v1.slot-asks.decline', $ask))
            ->assertForbidden()
            ->assertJsonPath('message', "You weren't asked to play this.");

        $this->actingAs($jo)->postJson(route('api.v1.slot-asks.decline', $ask))
            ->assertOk()
            ->assertJsonPath('data.asks', []);
    });

    it('stops asking, and asks again on Undo', function (): void {
        [$slot, $sam] = samsBassSlot();
        $ask = SlotAsk::factory()->for($slot)->create(['person_id' => member('Jo')->person->id]);

        $this->actingAs($sam)->deleteJson(route('api.v1.slot-asks.destroy', $ask))->assertOk()->assertJsonPath('data.asks', []);
        $this->actingAs($sam)->postJson(route('api.v1.slot-asks.restore', $ask))->assertOk()->assertJsonPath('data.asks.0.person.name', 'Jo');
        $this->actingAs($sam)->postJson(route('api.v1.slot-asks.accept', $ask))->assertForbidden();
    });

    it('only asks people with an account', function (): void {
        [$slot, $sam] = samsBassSlot();

        $this->actingAs($sam)->postJson(route('api.v1.slots.asks.store', $slot), ['person_id' => Person::factory()->guest()->create()->id])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['person_id' => 'Only people with an account can be asked. Write them in as a guest instead.']);
    });

    it('swaps a part someone is on once the person asked says yes', function (): void {
        [$slot, $sam] = samsBassSlot();
        $slot->forceFill(['person_id' => member('Rob')->person->id])->save();
        $jo = member('Jo');

        $this->actingAs($sam)->postJson(route('api.v1.slots.asks.store', $slot), ['person_id' => $jo->person->id])
            ->assertOk()
            ->assertJsonPath('data.person.name', 'Rob');

        $this->actingAs($jo)->postJson(route('api.v1.slot-asks.accept', SlotAsk::query()->sole()))
            ->assertOk()
            ->assertJsonPath('data.person.kind', 'you');
    });
});

describe('quick picks', function (): void {
    it('suggests who played the song, who you put on the part, then who plays it, not-going last', function (): void {
        [$slot, $sam] = samsBassSlot();
        $song = $slot->setSong->song;
        $jam = $slot->setSong->set->jam;
        $bass = Part::query()->where('key', 'bass')->sole();

        $jo = member('Jo');
        $pastJam = Jam::factory()->finished()->create(['starts_on' => today()->subYears(1)->startOfYear()->addMonths(2)]);
        $pastSet = Set::factory()->for($pastJam)->create();
        Slot::factory()->for(SetSong::factory()->for($pastSet)->for($song))->forPart('vocals')->takenBy($jo->person)->create();

        $priya = member('Priya');
        $yourOldSet = Set::factory()->for(Jam::factory()->finished()->create(['starts_on' => today()->subMonth()]))->create(['owner_person_id' => $sam->person->id]);
        Slot::factory()->for(SetSong::factory()->for($yourOldSet))->forPart('bass')->takenBy($priya->person)->create();

        $rob = member('Rob');
        $rob->person->parts()->attach($bass);
        Attendance::factory()->notComing()->create(['jam_id' => $jam->id, 'person_id' => $rob->person->id]);
        $alex = member('Alex');
        $alex->person->parts()->attach($bass);

        $this->actingAs($sam)->getJson(route('api.v1.slots.picks', $slot))
            ->assertOk()
            ->assertJsonPath('data.*.person.name', ['Jo', 'Priya', 'Alex', 'Rob'])
            ->assertJsonPath('data.*.reason', [
                'Played this in '.$pastJam->starts_on->format('F Y'),
                'On bass in your last set',
                'Plays bass',
                'Plays bass',
            ])
            ->assertJsonPath('data.3.person.attendance', 'not_coming');
    });

    it('puts people interested in a free part first, tagged (agreed 2027-01-01)', function (): void {
        [$slot, $sam] = samsBassSlot();
        $bass = Part::query()->where('key', 'bass')->sole();
        $alex = member('Alex');
        $alex->person->parts()->attach($bass);
        $zed = member('Zed');
        SlotInterest::factory()->for($slot)->create(['person_id' => $zed->person->id]);

        $this->actingAs($sam)->getJson(route('api.v1.slots.picks', $slot))
            ->assertOk()
            ->assertJsonPath('data.*.person.name', ['Zed', 'Alex'])
            ->assertJsonPath('data.*.reason', ['Might play bass', 'Plays bass'])
            ->assertJsonPath('data.*.is_interested', [true, false]);
    });

    it('puts people who are here first while the jam is on, guests checked in too', function (): void {
        [$slot, $sam] = samsBassSlot();
        $jam = $slot->setSong->set->jam;
        $jam->forceFill(['status' => JamStatus::InSession])->save();
        $bass = Part::query()->where('key', 'bass')->sole();
        $alex = member('Alex');
        $alex->person->parts()->attach($bass);
        $jo = member('Jo');
        $jo->person->parts()->attach($bass);
        Attendance::factory()->checkedIn()->create(['jam_id' => $jam->id, 'person_id' => $jo->person->id]);
        $steve = Person::factory()->guest()->create(['name' => 'Big Steve']);
        Attendance::factory()->checkedIn()->create(['jam_id' => $jam->id, 'person_id' => $steve->id]);

        $this->actingAs($sam)->getJson(route('api.v1.slots.picks', $slot))
            ->assertJsonPath('data.*.person.name', ['Jo', 'Big Steve', 'Alex'])
            ->assertJsonPath('data.*.reason', ['Plays bass', 'Here tonight', 'Plays bass'])
            ->assertJsonPath('data.*.person.is_here', [true, true, false]);
    });

    it('puts people on this part elsewhere tonight first, guests too (agreed 2026-12-27)', function (): void {
        [$slot, $sam] = samsBassSlot();
        $set = $slot->setSong->set;
        $set->jam->forceFill(['status' => JamStatus::InSession, 'starts_on' => now()->toDateString()])->save();
        $bass = Part::query()->where('key', 'bass')->sole();
        $alex = member('Alex');
        $alex->person->parts()->attach($bass);
        Attendance::factory()->checkedIn()->create(['jam_id' => $set->jam_id, 'person_id' => $alex->person->id]);
        $steve = Person::factory()->guest()->create(['name' => 'Big Steve']);
        Attendance::factory()->checkedIn()->create(['jam_id' => $set->jam_id, 'person_id' => $steve->id]);
        $paranoid = SetSong::factory()->for($set)->create(['song_id' => Song::factory()->create(['title' => 'Paranoid'])->id]);
        Slot::factory()->for($paranoid)->forPart('bass')->create(['person_id' => $steve->id]);

        $this->actingAs($sam)->getJson(route('api.v1.slots.picks', $slot))
            ->assertJsonPath('data.*.person.name', ['Big Steve', 'Alex'])
            ->assertJsonPath('data.*.reason', ['Bass on Paranoid tonight', 'Plays bass']);
    });

    it('says today, not tonight, for a jam that starts before 17:00 (agreed 2026-12-28)', function (): void {
        [$slot, $sam] = samsBassSlot();
        $set = $slot->setSong->set;
        $set->jam->forceFill(['status' => JamStatus::InSession, 'starts_on' => now()->toDateString(), 'start_time' => '14:00'])->save();
        $jo = member('Jo');
        Attendance::factory()->checkedIn()->create(['jam_id' => $set->jam_id, 'person_id' => $jo->person->id]);
        $steve = Person::factory()->guest()->create(['name' => 'Big Steve']);
        Attendance::factory()->checkedIn()->create(['jam_id' => $set->jam_id, 'person_id' => $steve->id]);
        $paranoid = SetSong::factory()->for($set)->create(['song_id' => Song::factory()->create(['title' => 'Paranoid'])->id]);
        Slot::factory()->for($paranoid)->forPart('bass')->create(['person_id' => $steve->id]);

        $this->actingAs($sam)->getJson(route('api.v1.slots.picks', $slot))
            ->assertJsonPath('data.*.reason', ['Bass on Paranoid today', 'Here today']);
    });

    it('offers a guest who is going to this jam, but not guests from elsewhere', function (): void {
        [$slot, $sam] = samsBassSlot();
        $set = $slot->setSong->set;
        $set->jam->forceFill(['starts_on' => now()->toDateString()])->save();
        $steve = Person::factory()->guest()->create(['name' => 'Big Steve']);
        Attendance::factory()->create(['jam_id' => $set->jam_id, 'person_id' => $steve->id]);
        $dave = Person::factory()->guest()->create(['name' => 'Dave']);
        foreach ([$steve, $dave] as $guest) {
            $other = SetSong::factory()->for($set)->create();
            Slot::factory()->for($other)->forPart('bass')->create(['person_id' => $guest->id]);
        }
        $elsewhere = Set::factory()->create();
        Attendance::factory()->create(['jam_id' => $elsewhere->jam_id, 'person_id' => $dave->id]);

        $this->actingAs($sam)->getJson(route('api.v1.slots.picks', $slot))->assertJsonPath('data.*.person.name', ['Big Steve']);
    });

    it("doesn't change the order before the night", function (): void {
        [$slot, $sam] = samsBassSlot();
        $bass = Part::query()->where('key', 'bass')->sole();
        $alex = member('Alex');
        $alex->person->parts()->attach($bass);
        $jo = member('Jo');
        $jo->person->parts()->attach($bass);
        Attendance::factory()->checkedIn()->create(['jam_id' => $slot->setSong->set->jam_id, 'person_id' => $jo->person->id]);

        $this->actingAs($sam)->getJson(route('api.v1.slots.picks', $slot))->assertJsonPath('data.*.person.name', ['Alex', 'Jo']);
    });

    it('leaves out you, whoever is on it, and anyone already asked', function (): void {
        [$slot, $sam] = samsBassSlot();
        $bass = Part::query()->where('key', 'bass')->sole();
        $sam->person->parts()->attach($bass);
        $jo = member('Jo');
        $jo->person->parts()->attach($bass);
        SlotAsk::factory()->for($slot)->create(['person_id' => $jo->person->id]);

        $this->actingAs($sam)->getJson(route('api.v1.slots.picks', $slot))->assertOk()->assertJsonPath('data', []);
    });

    it('says whether members found by name are going', function (): void {
        $jam = Jam::factory()->create();
        $dana = member('Dana');
        Attendance::factory()->create(['jam_id' => $jam->id, 'person_id' => $dana->person->id]);

        $this->actingAs(member('Sam'))->getJson(route('api.v1.people.index', ['search' => 'dan', 'jam' => $jam->id]))
            ->assertJsonPath('data.0.attendance', 'coming');
    });
});

describe('after the jam has finished', function (): void {
    it('lets admins change who played, without telling anyone, but nobody can be asked', function (): void {
        [$slot, $sam] = samsBassSlot();
        $slot->setSong->set->jam->forceFill(['status' => JamStatus::Finished])->save();
        $admin = User::factory()->admin()->create();
        $jo = member('Jo');

        $this->actingAs($sam)->postJson(route('api.v1.slots.put-on', $slot), ['version' => 1, 'person_id' => $jo->person->id])
            ->assertForbidden()
            ->assertJsonPath('message', 'This jam has finished.');
        $this->actingAs($admin)->postJson(route('api.v1.slots.asks.store', $slot), ['person_id' => $jo->person->id])
            ->assertForbidden()
            ->assertJsonPath('message', 'This jam has finished, so put them straight on instead.');

        $this->actingAs($admin)->postJson(route('api.v1.slots.put-on', $slot), ['version' => 1, 'person_id' => $jo->person->id])
            ->assertOk()
            ->assertJsonPath('data.person.name', 'Jo');
        $this->actingAs($admin)->postJson(route('api.v1.slots.take-name-off', $slot), ['version' => 2])
            ->assertOk()
            ->assertJsonPath('data.person', null);

        expect(Notice::query()->count())->toBe(0);
    });
});
