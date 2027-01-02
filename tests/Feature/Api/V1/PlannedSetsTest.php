<?php

use App\Enums\JamStatus;
use App\Enums\NoticeType;
use App\Models\Jam;
use App\Models\Notice;
use App\Models\Part;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\Song;
use App\Models\User;

it('plans a set with no jam, named after you, that only you can see', function (): void {
    $user = User::factory()->create();
    $user->person->update(['name' => 'Priya']);

    $id = $this->actingAs($user)->postJson(route('api.v1.sets.plan'))
        ->assertCreated()
        ->assertJsonPath('data.name', "Priya's set")
        ->assertJsonPath('data.is_planned', true)
        ->assertJsonPath('data.is_taking_names', false)
        ->assertJsonPath('data.abilities.put_on_jam', true)
        ->assertJsonPath('data.abilities.take_off_jam', false)
        ->assertJsonPath('data.abilities.ask_to_play', true)
        ->json('data.id');

    expect(Set::query()->find($id)->jam_id)->toBeNull();

    $this->actingAs($user)->getJson(route('api.v1.sets.show', $id))->assertOk()->assertJsonPath('data.id', $id);
    $this->actingAs(User::factory()->create())->getJson(route('api.v1.sets.show', $id))->assertNotFound();
    $this->actingAs(User::factory()->admin()->create())->getJson(route('api.v1.sets.show', $id))->assertNotFound();
});

it('shows a planned set to its helpers and the people put on its parts, who can only look', function (): void {
    $set = Set::factory()->planned()->create();
    $helper = User::factory()->create();
    $set->collaborators()->attach($helper->person);
    $player = User::factory()->create();
    $setSong = SetSong::factory()->for($set)->create();
    Slot::factory()->for($setSong)->forPart('bass')->create(['person_id' => $player->person->id]);

    $this->actingAs($helper)->getJson(route('api.v1.sets.show', $set))->assertOk()->assertJsonPath('data.abilities.put_on_jam', true);
    $this->actingAs($player)->getJson(route('api.v1.sets.show', $set))
        ->assertOk()
        ->assertJsonPath('data.abilities.manage', false)
        ->assertJsonPath('data.abilities.put_on_jam', false);
    $this->actingAs($player)->putJson(route('api.v1.sets.jam.update', $set), ['jam_id' => Jam::factory()->create()->id])->assertForbidden();
});

it('shows a set on a jam to anyone signed in', function (): void {
    $set = Set::factory()->for(Jam::factory())->create();

    $this->getJson(route('api.v1.sets.show', $set))->assertUnauthorized();
    $this->actingAs(User::factory()->create())->getJson(route('api.v1.sets.show', $set))->assertOk();
});

it('puts a planned set on the end of a jam and tells people a new set is up', function (): void {
    $owner = User::factory()->create();
    $owner->person->update(['name' => 'Priya']);
    $member = User::factory()->create();
    $jam = Jam::factory()->create(['starts_on' => now()->addWeek()->toDateString()]);
    Set::factory()->for($jam)->create(['position' => 3]);
    $set = Set::factory()->planned()->create(['owner_person_id' => $owner->person->id, 'name' => 'Funk hour', 'version' => 1]);
    SetSong::factory()->for($set)->for(Song::factory()->create(['title' => 'Superstition']))->create();

    $this->actingAs($owner)->putJson(route('api.v1.sets.jam.update', $set), ['jam_id' => $jam->id])
        ->assertOk()
        ->assertJsonPath('data.is_planned', false)
        ->assertJsonPath('data.version', 2)
        ->assertJsonPath('data.abilities.take_off_jam', true);

    expect($set->fresh())->jam_id->toBe($jam->id)->position->toBe(4)
        ->and(Notice::query()->where('person_id', $member->person->id)->count())->toBe(1)
        ->and(Notice::query()->where('person_id', $owner->person->id)->count())->toBe(0);

    $this->actingAs($owner)->putJson(route('api.v1.sets.jam.update', $set), ['jam_id' => $jam->id])
        ->assertForbidden()
        ->assertJsonPath('message', "This set is already on {$jam->name}.");
});

it('takes a set off its jam back to planned, and the new-set notice with it', function (): void {
    $owner = User::factory()->create();
    $member = User::factory()->create();
    $jam = Jam::factory()->create(['starts_on' => now()->addWeek()->toDateString()]);
    $set = Set::factory()->planned()->create(['owner_person_id' => $owner->person->id]);
    SetSong::factory()->for($set)->create();
    $this->actingAs($owner)->putJson(route('api.v1.sets.jam.update', $set), ['jam_id' => $jam->id])->assertOk();

    $this->actingAs($owner)->deleteJson(route('api.v1.sets.jam.destroy', $set))
        ->assertOk()
        ->assertJsonPath('data.is_planned', true);

    expect($set->fresh()->jam_id)->toBeNull()
        ->and(Notice::query()->where('person_id', $member->person->id)->count())->toBe(0);
});

it("keeps a set on its jam once a song on it has been played, or for anyone who doesn't run it (admins aside, agreed 2026-12-24)", function (): void {
    $owner = User::factory()->create();
    $set = Set::factory()->for(Jam::factory()->inSession())->create(['owner_person_id' => $owner->person->id]);
    $setSong = SetSong::factory()->for($set)->create();

    $this->actingAs(User::factory()->create())->deleteJson(route('api.v1.sets.jam.destroy', $set))->assertForbidden();

    $setSong->forceFill(['played_at' => now()])->save();

    $this->actingAs($owner)->deleteJson(route('api.v1.sets.jam.destroy', $set))
        ->assertForbidden()
        ->assertJsonPath('message', 'Songs on this set have been played, so this set stays on the jam.');
});

it("won't put a set on a jam that has finished", function (): void {
    $owner = User::factory()->create();
    $set = Set::factory()->planned()->create(['owner_person_id' => $owner->person->id]);

    $this->actingAs($owner)->putJson(route('api.v1.sets.jam.update', $set), ['jam_id' => Jam::factory()->finished()->create()->id])->assertForbidden();
    $this->actingAs($owner)->putJson(route('api.v1.sets.jam.update', $set), ['jam_id' => 999])->assertUnprocessable();
});

it('only lets you see a planned set someone put you on, not people who are only on another set', function (): void {
    $set = Set::factory()->planned()->create();
    $other = Person::factory()->create();
    Slot::factory()->for(SetSong::factory()->for(Set::factory()->planned()))->forPart('drums')->create(['person_id' => $other->id]);
    $user = User::factory()->create();

    $this->actingAs($user)->getJson(route('api.v1.sets.show', $set))->assertNotFound();
});

it('lets whoever runs a planned set put people on its parts, who can then see it there and on Sets', function (): void {
    $owner = User::factory()->create();
    $jo = User::factory()->create();
    $set = Set::factory()->planned()->create(['owner_person_id' => $owner->person->id, 'name' => 'Soul corner']);
    $slot = Slot::factory()->for(SetSong::factory()->for($set))->forPart('bass')->free()->create();

    $this->actingAs($jo)->getJson(route('api.v1.sets.show', $set))->assertNotFound();
    $this->actingAs($jo)->postJson(route('api.v1.slots.sign-up', $slot), ['version' => $slot->version])->assertForbidden();

    $this->actingAs($owner)->postJson(route('api.v1.slots.put-on', $slot), ['version' => $slot->version, 'person_id' => $jo->person->id])->assertOk();

    $this->actingAs($jo)->getJson(route('api.v1.sets.show', $set))->assertOk();
    $this->actingAs($jo)->getJson(route('api.v1.sets.index', ['filter' => 'planned']))
        ->assertJsonPath('data.0.name', 'Soul corner')
        ->assertJsonPath('data.0.role', 'plays');
});

it('starts and plans a set with the name written before it was saved', function (): void {
    $user = User::factory()->create();
    $jam = Jam::factory()->create();

    $this->actingAs($user)->postJson(route('api.v1.sets.store', $jam), ['name' => '  Soul corner '])->assertCreated()->assertJsonPath('data.name', 'Soul corner');
    $this->actingAs($user)->postJson(route('api.v1.sets.plan'), ['name' => 'Funk ideas'])->assertCreated()->assertJsonPath('data.name', 'Funk ideas');
    $this->actingAs($user)->postJson(route('api.v1.sets.plan'), ['name' => str_repeat('x', 81)])->assertUnprocessable();
});

it('lets an admin unschedule someone else\'s set, telling its owner, and Undo takes that back', function (): void {
    $owner = User::factory()->create();
    $admin = User::factory()->admin()->create();
    $host = User::factory()->create();
    $jam = Jam::factory()->create(['name' => 'Friday jam', 'host_person_id' => $host->person->id, 'starts_on' => now()->addWeek()->toDateString()]);
    $set = Set::factory()->for($jam)->create(['owner_person_id' => $owner->person->id, 'name' => 'Funk hour']);
    SetSong::factory()->for($set)->create();

    $this->actingAs(User::factory()->create())->deleteJson(route('api.v1.sets.jam.destroy', $set))->assertForbidden();
    $this->actingAs($admin)->deleteJson(route('api.v1.sets.jam.destroy', $set))->assertOk()->assertJsonPath('data.is_planned', true);

    $notice = Notice::query()->where('person_id', $owner->person->id)->sole();
    expect($notice->data['changes'])->toBe(['unscheduled this set from Friday jam']);

    $this->actingAs($admin)->putJson(route('api.v1.sets.jam.update', $set), ['jam_id' => $jam->id])->assertOk();

    expect($set->fresh()->jam_id)->toBe($jam->id)
        ->and(Notice::query()->where('person_id', $owner->person->id)->count())->toBe(0);
});

it('keeps a set on its jam once anything on it has been played, even for an admin', function (): void {
    $jam = Jam::factory()->inSession()->create();
    $set = Set::factory()->for($jam)->create();
    SetSong::factory()->for($set)->create(['played_at' => now()]);

    $this->actingAs(User::factory()->admin()->create())->deleteJson(route('api.v1.sets.jam.destroy', $set))
        ->assertForbidden()
        ->assertJsonPath('message', 'Songs on this set have been played, so this set stays on the jam.');
});

it('lets the jam\'s host unschedule a set on their jam, and put it back on that jam but no other', function (): void {
    $owner = User::factory()->create();
    $host = User::factory()->create();
    $jam = Jam::factory()->create(['name' => 'Friday jam', 'host_person_id' => $host->person->id, 'starts_on' => now()->addWeek()->toDateString()]);
    $otherJam = Jam::factory()->create(['host_person_id' => $host->person->id, 'starts_on' => now()->addWeeks(2)->toDateString()]);
    $set = Set::factory()->for($jam)->create(['owner_person_id' => $owner->person->id]);
    $neverOnTheirJam = Set::factory()->planned()->create(['owner_person_id' => $owner->person->id]);

    $this->actingAs($host)->getJson(route('api.v1.jams.show', $jam))->assertJsonPath('data.sets.0.abilities.take_off_jam', true);
    $this->actingAs($host)->deleteJson(route('api.v1.sets.jam.destroy', $set))->assertOk();
    expect(Notice::query()->where('person_id', $owner->person->id)->sole()->data['changes'])->toBe(['unscheduled this set from Friday jam']);

    $this->actingAs($host)->putJson(route('api.v1.sets.jam.update', $set), ['jam_id' => $otherJam->id])->assertForbidden();
    $this->actingAs($host)->putJson(route('api.v1.sets.jam.update', $neverOnTheirJam), ['jam_id' => $jam->id])->assertForbidden();
    $this->actingAs($host)->putJson(route('api.v1.sets.jam.update', $set), ['jam_id' => $jam->id])->assertOk();

    expect($set->fresh())->jam_id->toBe($jam->id)->unscheduled_from_jam_id->toBeNull()
        ->and(Notice::query()->where('person_id', $owner->person->id)->count())->toBe(0);
});

it('lets the host send an unplayed set back to planned after the jam has finished, with Undo', function (): void {
    $owner = User::factory()->create();
    $host = User::factory()->create();
    $jam = Jam::factory()->create(['name' => 'Friday jam', 'host_person_id' => $host->person->id, 'status' => JamStatus::Finished]);
    $set = Set::factory()->for($jam)->create(['owner_person_id' => $owner->person->id]);
    SetSong::factory()->for($set)->create();
    $played = Set::factory()->for($jam)->create(['owner_person_id' => $owner->person->id]);
    SetSong::factory()->for($played)->create(['played_at' => now()]);

    $this->actingAs(User::factory()->create())->deleteJson(route('api.v1.sets.jam.destroy', $set))->assertForbidden();
    $this->actingAs($host)->deleteJson(route('api.v1.sets.jam.destroy', $played))->assertForbidden();
    $this->actingAs($host)->deleteJson(route('api.v1.sets.jam.destroy', $set))->assertOk()->assertJsonPath('data.is_planned', true);
    expect(Notice::query()->where('person_id', $owner->person->id)->sole()->data['changes'])->toBe(['unscheduled this set from Friday jam']);

    $this->actingAs($host)->putJson(route('api.v1.sets.jam.update', $set), ['jam_id' => $jam->id])->assertOk();
    expect($set->fresh()->jam_id)->toBe($jam->id)
        ->and(Notice::query()->where('person_id', $owner->person->id)->count())->toBe(0);
});

describe('looking for performers (agreed 2026-12-26)', function (): void {
    it('pins a planned set up for everyone to see and sign up to, and Stop looking keeps the names on it', function (): void {
        $sofie = User::factory()->create();
        $set = Set::factory()->planned()->create(['owner_person_id' => $sofie->person->id, 'name' => 'Alter Bridge']);
        $setSong = SetSong::factory()->for($set)->create();
        $drums = Slot::factory()->for($setSong)->forPart('drums')->free()->create();
        $jo = User::factory()->create();

        $this->actingAs($jo)->getJson(route('api.v1.sets.show', $set))->assertNotFound();
        $this->actingAs($jo)->patchJson(route('api.v1.sets.update', $set), ['version' => $set->version, 'is_looking_for_performers' => true])->assertForbidden();

        $this->actingAs($sofie)->getJson(route('api.v1.sets.show', $set))->assertJsonPath('data.abilities.look_for_performers', true);
        $this->actingAs($sofie)->patchJson(route('api.v1.sets.update', $set), ['version' => $set->version, 'is_looking_for_performers' => true])
            ->assertOk()
            ->assertJsonPath('data.is_looking_for_performers', true);

        $this->actingAs($jo)->getJson(route('api.v1.sets.show', $set))
            ->assertOk()
            ->assertJsonPath('data.abilities.look_for_performers', false)
            ->assertJsonPath('data.abilities.manage', false);
        $this->actingAs($jo)->getJson(route('api.v1.sets.index', ['filter' => 'everyone']))
            ->assertJsonPath('data.0.id', $set->id)
            ->assertJsonPath('data.0.when', 'looking')
            ->assertJsonPath('data.0.is_looking_for_performers', true);
        $this->actingAs($jo)->getJson(route('api.v1.sets.index', ['filter' => 'yours']))->assertJsonCount(0, 'data');
        $this->actingAs($jo)->postJson(route('api.v1.slots.sign-up', $drums), ['version' => $drums->version])->assertOk();

        $this->actingAs($sofie)->patchJson(route('api.v1.sets.update', $set), ['version' => $set->fresh()->version, 'is_looking_for_performers' => false])->assertOk();

        // Jo is on it now, so still sees it; anyone else doesn't.
        $this->actingAs($jo)->getJson(route('api.v1.sets.show', $set))->assertOk();
        $this->actingAs(User::factory()->create())->getJson(route('api.v1.sets.show', $set))->assertNotFound();
        expect($drums->fresh()->person_id)->toBe($jo->person->id);
    });

    it("keeps private planned sets out of admins' view in the app, and lets an admin editing one they're on schedule it", function (): void {
        $set = Set::factory()->planned()->create();
        $admin = User::factory()->admin()->create();

        $this->actingAs($admin)->getJson(route('api.v1.sets.show', $set))->assertNotFound();
        $this->actingAs($admin)->getJson(route('api.v1.sets.index', ['filter' => 'everyone']))->assertJsonCount(0, 'data');

        Slot::factory()->for(SetSong::factory()->for($set)->create())->forPart('drums')->create(['person_id' => $admin->person->id]);
        $this->actingAs($admin)->getJson(route('api.v1.sets.show', $set))
            ->assertJsonPath('data.abilities.put_on_jam', true)
            ->assertJsonPath('data.abilities.look_for_performers', true);
        $this->actingAs($admin)->putJson(route('api.v1.sets.jam.update', $set), ['jam_id' => Jam::factory()->create()->id])->assertOk();
    });
});

describe('the notice when a set starts looking for performers (agreed 2026-12-26)', function (): void {
    function lookingSet(User $owner): Set
    {
        $set = Set::factory()->planned()->create(['owner_person_id' => $owner->person->id, 'name' => 'Alter Bridge']);
        $drums = Part::query()->where('key', 'drums')->sole();
        $bass = Part::query()->where('key', 'bass')->sole();

        foreach (['Blackbird', 'Rise Today'] as $index => $title) {
            $setSong = SetSong::factory()->for($set)->for(Song::factory()->create(['title' => $title]))->create(['position' => $index + 1]);
            Slot::factory()->for($setSong)->free()->create(['part_id' => $drums->id]);
            Slot::factory()->for($setSong)->free()->create(['part_id' => $bass->id]);
        }

        return $set;
    }

    function look(User $user, Set $set, bool $isLooking): void
    {
        test()->actingAs($user)->patchJson(route('api.v1.sets.update', $set), ['version' => $set->fresh()->version, 'is_looking_for_performers' => $isLooking])->assertOk();
    }

    it('tells members who play an open part, naming only their parts, once per set', function (): void {
        $sofie = User::factory()->create(['name' => 'Sofie Lund']);
        $set = lookingSet($sofie);
        $drummer = User::factory()->create();
        $drummer->person->parts()->attach(Part::query()->where('key', 'drums')->sole());
        $singer = User::factory()->create();
        $singer->person->parts()->attach(Part::query()->where('key', 'vocals')->sole());
        $sofie->person->parts()->attach(Part::query()->where('key', 'drums')->sole());

        look($sofie, $set, true);

        $notice = Notice::query()->where('person_id', $drummer->person->id)->sole();
        expect($notice->text())->toBe("Sofie Lund's set Alter Bridge is looking for drums: Blackbird and Rise Today")
            ->and($notice->type->phoneTitle($notice->data))->toBe('Alter Bridge is looking for drums')
            ->and($notice->url())->toBe("/sets/{$set->id}")
            ->and(Notice::query()->where('type', NoticeType::LookingForPerformers)->count())->toBe(1);

        // Stopping later keeps it; looking again doesn't send another.
        $this->travel(5)->minutes();
        look($sofie, $set, false);
        look($sofie, $set, true);
        expect(Notice::query()->where('type', NoticeType::LookingForPerformers)->count())->toBe(1);
    });

    it('takes the notice back on Undo, and leaves out anyone already on the set', function (): void {
        $sofie = User::factory()->create();
        $set = lookingSet($sofie);
        $bassist = User::factory()->create();
        $bassist->person->parts()->attach(Part::query()->where('key', 'bass')->sole());
        $onIt = User::factory()->create();
        $onIt->person->parts()->attach(Part::query()->where('key', 'bass')->sole());
        $set->setSongs()->first()->slots()->whereHas('part', fn ($part) => $part->where('key', 'drums'))->update(['person_id' => $onIt->person->id]);

        look($sofie, $set, true);
        expect(Notice::query()->where('person_id', $bassist->person->id)->sole()->text())->toContain('is looking for bass')
            ->and(Notice::query()->where('person_id', $onIt->person->id)->exists())->toBeFalse();

        look($sofie, $set, false);
        expect(Notice::query()->where('type', NoticeType::LookingForPerformers)->exists())->toBeFalse();
    });
});

it("opens a planned set's own sign-ups when it starts looking, without telling the owner, so it lands on a jam open", function (): void {
    $sofie = User::factory()->create();
    $set = Set::factory()->planned()->create(['owner_person_id' => $sofie->person->id, 'is_taking_names' => false]);

    $this->actingAs($sofie)->patchJson(route('api.v1.sets.update', $set), ['version' => $set->version, 'is_looking_for_performers' => true])
        ->assertOk()
        ->assertJsonPath('data.is_taking_names_on_set', true);

    // Undo sends both back.
    $this->actingAs($sofie)->patchJson(route('api.v1.sets.update', $set), ['version' => $set->fresh()->version, 'is_looking_for_performers' => false, 'is_taking_names' => false])->assertOk();
    expect($set->fresh())->is_taking_names->toBeFalse()->is_looking_for_performers->toBeFalse()
        ->and(Notice::query()->count())->toBe(0);
});

it("counts other people's current sets under Yours, for the see-all line (agreed 2026-12-26)", function (): void {
    $me = User::factory()->create();
    $jam = Jam::factory()->create(['starts_on' => today()->addWeek()]);
    Set::factory()->for($jam)->create(['owner_person_id' => $me->person->id]);
    Set::factory()->for($jam)->count(2)->create();
    Set::factory()->planned()->create(['is_looking_for_performers' => true]);
    Set::factory()->planned()->create();
    Set::factory()->for(Jam::factory()->create(['starts_on' => today()->subMonth(), 'status' => JamStatus::Finished]))->create();

    $this->actingAs($me)->getJson(route('api.v1.sets.index'))
        ->assertJsonPath('meta.others_count', 3)
        ->assertJsonCount(1, 'data')
        ->assertJsonStructure(['data' => [['created_at']]]);
    $this->actingAs($me)->getJson(route('api.v1.sets.index', ['filter' => 'everyone']))->assertJsonPath('meta.others_count', 0);
});

describe('moving a set straight to another jam (user decision 2027-01-02)', function (): void {
    /**
     * Priya's set on Friday jam, with Jo on bass, and Tuesday jam coming up with its own host.
     *
     * @return array{set: Set, friday: Jam, tuesday: Jam, fridayHost: User, tuesdayHost: User, owner: User, jo: User, slot: Slot}
     */
    function setToMove(): array
    {
        $fridayHost = User::factory()->create();
        $tuesdayHost = User::factory()->create();
        $owner = User::factory()->create();
        $owner->person->update(['name' => 'Priya']);
        $jo = User::factory()->create();
        $friday = Jam::factory()->create(['name' => 'Friday jam', 'starts_on' => now()->addWeek()->toDateString(), 'host_person_id' => $fridayHost->person->id]);
        $tuesday = Jam::factory()->create(['name' => 'Tuesday jam', 'starts_on' => now()->addWeeks(2)->toDateString(), 'host_person_id' => $tuesdayHost->person->id]);
        Set::factory()->for($tuesday)->create(['position' => 2]);
        $set = Set::factory()->for($friday)->create(['name' => 'Heavy hour', 'owner_person_id' => $owner->person->id, 'running_order' => 1, 'version' => 1]);
        $slot = Slot::factory()->for(SetSong::factory()->for($set)->for(Song::factory()->create(['title' => 'Paranoid'])))->forPart('bass')->create(['person_id' => $jo->person->id]);

        return compact('set', 'friday', 'tuesday', 'fridayHost', 'tuesdayHost', 'owner', 'jo', 'slot');
    }

    it('lets the host move someone’s set to the end of another jam, names and all, and tells the owner, that host and the players', function (): void {
        ['set' => $set, 'friday' => $friday, 'tuesday' => $tuesday, 'fridayHost' => $host, 'tuesdayHost' => $tuesdayHost, 'owner' => $owner, 'jo' => $jo, 'slot' => $slot] = setToMove();

        $this->actingAs($host)->putJson(route('api.v1.sets.jam.update', $set), ['jam_id' => $tuesday->id])
            ->assertOk()
            ->assertJsonPath('data.jam_id', $tuesday->id)
            ->assertJsonPath('data.version', 2);

        expect($set->fresh())->jam_id->toBe($tuesday->id)->position->toBe(3)->running_order->toBeNull()->unscheduled_from_jam_id->toBe($friday->id)
            ->and($slot->fresh()->person_id)->toBe($jo->person->id);

        $ownerNotice = Notice::query()->where('person_id', $owner->person->id)->where('type', NoticeType::SetChanged)->sole();
        expect($ownerNotice->text())->toBe("{$host->person->displayName()} (host) changed Heavy hour: moved this set from Friday jam to Tuesday jam");
        expect(Notice::query()->where('person_id', $tuesdayHost->person->id)->sole()->text())
            ->toBe("{$host->person->displayName()} moved Heavy hour from Friday jam to your jam Tuesday jam");
        expect(Notice::query()->where('person_id', $jo->person->id)->where('type', NoticeType::SetMovedJam)->sole()->text())
            ->toBe("{$host->person->displayName()} moved Heavy hour from Friday jam to Tuesday jam, where you’re on bass on Paranoid");
        expect(Notice::query()->where('person_id', $host->person->id)->count())->toBe(0);
    });

    it('moves it straight back on Undo, for the host it came from, and takes the notices back', function (): void {
        ['set' => $set, 'friday' => $friday, 'tuesday' => $tuesday, 'fridayHost' => $host] = setToMove();
        $this->actingAs($host)->putJson(route('api.v1.sets.jam.update', $set), ['jam_id' => $tuesday->id])->assertOk();

        $this->actingAs($host)->putJson(route('api.v1.sets.jam.update', $set), ['jam_id' => $friday->id])->assertOk();

        expect($set->fresh()->jam_id)->toBe($friday->id)
            ->and(Notice::query()->whereIn('type', [NoticeType::SetMovedJam, NoticeType::SetMovedHere, NoticeType::SetChanged])->count())->toBe(0);
    });

    it('lets whoever runs the set and admins move it too, but nobody else', function (): void {
        ['set' => $set, 'friday' => $friday, 'tuesday' => $tuesday, 'owner' => $owner, 'jo' => $jo] = setToMove();

        $this->actingAs($jo)->putJson(route('api.v1.sets.jam.update', $set), ['jam_id' => $tuesday->id])
            ->assertForbidden()
            ->assertJsonPath('message', 'Only the people running this set can unschedule this set.');
        $this->actingAs($owner)->putJson(route('api.v1.sets.jam.update', $set), ['jam_id' => $tuesday->id])->assertOk();
        $this->actingAs(User::factory()->admin()->create())->putJson(route('api.v1.sets.jam.update', $set), ['jam_id' => $friday->id])->assertOk();

        expect($set->fresh()->jam_id)->toBe($friday->id);
    });

    it('only moves to a jam that’s coming up and taking names, and never once something on the set was played', function (): void {
        ['set' => $set, 'fridayHost' => $host, 'tuesday' => $tuesday] = setToMove();

        $this->actingAs($host)->putJson(route('api.v1.sets.jam.update', $set), ['jam_id' => Jam::factory()->finished()->create()->id])
            ->assertForbidden()
            ->assertJsonPath('message', 'A set can only move to a jam that’s coming up.');
        $this->actingAs($host)->putJson(route('api.v1.sets.jam.update', $set), ['jam_id' => Jam::factory()->inSession()->create()->id])->assertForbidden();

        $tuesday->forceFill(['is_taking_names' => false])->save();
        $this->actingAs($host)->putJson(route('api.v1.sets.jam.update', $set), ['jam_id' => $tuesday->id])
            ->assertForbidden()
            ->assertJsonPath('message', 'Sign-ups are closed for this jam.');

        $tuesday->forceFill(['is_taking_names' => true])->save();
        $set->setSongs()->first()->forceFill(['played_at' => now()])->save();
        $this->actingAs($host)->putJson(route('api.v1.sets.jam.update', $set), ['jam_id' => $tuesday->id])
            ->assertForbidden()
            ->assertJsonPath('message', 'Songs on this set have been played, so this set stays on the jam.');
    });
});
