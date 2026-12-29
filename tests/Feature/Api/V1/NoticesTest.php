<?php

use App\Enums\AttendanceStatus;
use App\Enums\NoticeType;
use App\Models\Attendance;
use App\Models\Jam;
use App\Models\Notice;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\SlotAsk;
use App\Models\Song;
use App\Models\SwapAsk;
use App\Models\User;

function noticeMember(string $name): User
{
    $user = User::factory()->create();
    $user->person->update(['name' => $name]);

    return $user;
}

/** What one person has been told, in words, oldest first. */
function toldTo(User|Person $who): array
{
    $person = $who instanceof User ? $who->person : $who;

    return Notice::query()->where('person_id', $person->id)->unread()->oldest('id')->get()->map->text()->all();
}

/**
 * Priya's set at Friday jam, with Valerie on it and a free bass part.
 *
 * @return array{0: Set, 1: Slot, 2: User}
 */
function priyasSet(): array
{
    $priya = noticeMember('Priya');
    $set = Set::factory()->for(Jam::factory()->create(['name' => 'Friday jam']))->create(['owner_person_id' => $priya->person->id, 'name' => "Priya's set"]);
    $setSong = SetSong::factory()->for($set)->for(Song::factory()->create(['title' => 'Valerie']))->create();
    $slot = Slot::factory()->for($setSong)->forPart('bass')->free()->create(['position' => 1]);

    return [$set, $slot, $priya];
}

describe('swaps', function (): void {
    it('tells the asker and whoever runs the set when a part is handed over, and Undo takes it back', function (): void {
        [$set, $slot, $priya] = priyasSet();
        $jo = noticeMember('Jo');
        $sam = noticeMember('Sam');
        $slot->forceFill(['person_id' => $jo->person->id])->save();
        $ask = SwapAsk::factory()->for($slot)->create(['person_id' => $sam->person->id]);

        $this->actingAs($jo)->postJson(route('api.v1.swap-asks.accept', $ask))->assertOk();

        expect(toldTo($sam))->toBe(['Jo let you have bass on Valerie'])
            ->and(toldTo($priya))->toBe(['Bass on Valerie changed from Jo to Sam'])
            ->and(toldTo($jo))->toBe([]);

        $this->actingAs($jo)->postJson(route('api.v1.swap-asks.take-back', $ask))->assertOk();

        expect(toldTo($sam))->toBe([])->and(toldTo($priya))->toBe([]);
    });

    it('tells the asker when the holder keeps it, and Undo takes it back', function (): void {
        [, $slot] = priyasSet();
        $jo = noticeMember('Jo');
        $sam = noticeMember('Sam');
        $slot->forceFill(['person_id' => $jo->person->id])->save();
        $ask = SwapAsk::factory()->for($slot)->create(['person_id' => $sam->person->id]);

        $this->actingAs($jo)->postJson(route('api.v1.swap-asks.decline', $ask))->assertOk();
        expect(toldTo($sam))->toBe(['Jo kept bass on Valerie']);

        $this->actingAs($jo)->postJson(route('api.v1.swap-asks.restore', $ask))->assertOk();
        expect(toldTo($sam))->toBe([]);
    });
});

describe('asks to play', function (): void {
    it("tells whoever asked when you're in or can't", function (): void {
        [, $slot, $priya] = priyasSet();
        $jo = noticeMember('Jo');
        $ana = noticeMember('Ana');
        $asked = SlotAsk::factory()->for($slot)->create(['person_id' => $jo->person->id]);
        $other = SlotAsk::factory()->for($slot)->create(['person_id' => $ana->person->id]);

        $this->actingAs($ana)->postJson(route('api.v1.slot-asks.decline', $other))->assertOk();
        $this->actingAs($jo)->postJson(route('api.v1.slot-asks.accept', $asked))->assertOk();

        expect(toldTo($priya))->toBe(["Ana can't play bass on Valerie this time", "Jo's in for bass on Valerie"]);
    });
});

describe('your parts', function (): void {
    it('tells you when someone puts you on or takes you off', function (): void {
        [, $slot, $priya] = priyasSet();
        $jo = noticeMember('Jo');

        $this->actingAs($priya)->postJson(route('api.v1.slots.put-on', $slot), ['version' => $slot->version, 'person_id' => $jo->person->id])->assertOk();
        expect(toldTo($jo))->toBe(['Priya put you on bass on Valerie'])
            ->and(Notice::query()->where('person_id', $jo->person->id)->sole()->actorId())->toBe($priya->person->id);

        Notice::query()->update(['read_at' => now()]);
        $this->actingAs($priya)->postJson(route('api.v1.slots.take-name-off', $slot), ['version' => $slot->fresh()->version])->assertOk();
        expect(toldTo($jo))->toBe(['Priya removed you from bass on Valerie']);
    });

    it('says nothing when a name is put on and straight off again', function (): void {
        [, $slot, $priya] = priyasSet();
        $jo = noticeMember('Jo');

        $this->actingAs($priya)->postJson(route('api.v1.slots.put-on', $slot), ['version' => $slot->version, 'person_id' => $jo->person->id])->assertOk();
        $this->actingAs($priya)->postJson(route('api.v1.slots.take-name-off', $slot), ['version' => $slot->fresh()->version])->assertOk();

        expect(toldTo($jo))->toBe([]);
    });

    it('never tells you about what you did yourself', function (): void {
        [, $slot, $priya] = priyasSet();
        $jo = noticeMember('Jo');

        $this->actingAs($jo)->postJson(route('api.v1.slots.sign-up', $slot), ['version' => $slot->version])->assertOk();
        $this->actingAs($jo)->postJson(route('api.v1.slots.take-name-off', $slot), ['version' => $slot->fresh()->version])->assertOk();

        expect(toldTo($jo))->toBe([]);
        expect(Notice::query()->where('type', NoticeType::TakenOff)->exists())->toBeFalse();
    });

    it('tells people when their song or set is rubbed out, and Undo takes it back', function (): void {
        [$set, $slot, $priya] = priyasSet();
        $jo = noticeMember('Jo');
        $slot->forceFill(['person_id' => $jo->person->id])->save();
        $other = SetSong::factory()->for($set)->for(Song::factory()->create(['title' => 'Black Dog']))->create();
        Slot::factory()->for($other)->forPart('vocals')->takenBy($jo->person)->create();

        $this->actingAs($priya)->deleteJson(route('api.v1.set-songs.destroy', $slot->setSong))->assertNoContent();
        expect(toldTo($jo))->toBe(["Priya deleted Valerie from Priya's set, where you were on bass"]);

        $this->actingAs($priya)->postJson(route('api.v1.set-songs.restore', $slot->setSong))->assertOk();
        expect(toldTo($jo))->toBe([]);

        $this->actingAs($priya)->deleteJson(route('api.v1.sets.destroy', $set))->assertNoContent();
        expect(toldTo($jo))->toBe(["Priya deleted Priya's set, where you were on 2 parts"]);
    });

    it("doesn't tell guests", function (): void {
        [, $slot, $priya] = priyasSet();
        $guest = Person::factory()->create(['name' => 'Dave']);
        $slot->forceFill(['person_id' => $guest->id])->save();

        $this->actingAs($priya)->postJson(route('api.v1.slots.take-name-off', $slot), ['version' => $slot->version])->assertOk();

        expect(Notice::query()->count())->toBe(0);
    });
});

describe('your sets', function (): void {
    it('groups quick sign-ups on your set into one notice', function (): void {
        [$set, $slot, $priya] = priyasSet();
        $drums = Slot::factory()->for($slot->setSong)->forPart('drums')->free()->create(['position' => 2]);
        $keys = Slot::factory()->for($slot->setSong)->forPart('keys')->free()->create(['position' => 3]);

        $this->actingAs(noticeMember('Jo'))->postJson(route('api.v1.slots.sign-up', $slot), ['version' => $slot->version])->assertOk();
        expect(toldTo($priya))->toBe(['Jo signed up for bass on Valerie']);

        $this->actingAs(noticeMember('Ana'))->postJson(route('api.v1.slots.sign-up', $drums), ['version' => $drums->version])->assertOk();
        $this->actingAs(noticeMember('Kit'))->postJson(route('api.v1.slots.sign-up', $keys), ['version' => $keys->version])->assertOk();
        expect(toldTo($priya))->toBe(["Jo, Ana and Kit signed up on Priya's set"])
            ->and(Notice::query()->where('person_id', $priya->person->id)->sole()->actorName())->toBe('Kit');

        Notice::query()->update(['read_at' => now()]);
        $this->actingAs(User::query()->whereHas('person', fn ($query) => $query->where('name', 'Ana'))->sole())
            ->postJson(route('api.v1.slots.take-name-off', $drums), ['version' => $drums->fresh()->version])->assertOk();
        $this->actingAs(noticeMember('Lou'))->postJson(route('api.v1.slots.sign-up', $drums), ['version' => $drums->fresh()->version])->assertOk();
        expect(toldTo($priya))->toBe(['Lou signed up for drums on Valerie']);
    });

    it('tells helpers when they are added or taken off', function (): void {
        [$set, , $priya] = priyasSet();
        $jo = noticeMember('Jo');

        $this->actingAs($priya)->postJson(route('api.v1.sets.helpers.store', $set), ['person_id' => $jo->person->id])->assertOk();
        expect(toldTo($jo))->toBe(["Priya added you as a collaborator on Priya's set"]);

        $this->travel(15)->minutes();
        $this->actingAs($priya)->deleteJson(route('api.v1.sets.helpers.destroy', [$set, $jo->person]))->assertOk();
        expect(toldTo($jo))->toBe(["Priya added you as a collaborator on Priya's set", "Priya removed you as a collaborator on Priya's set"]);
    });
});

describe('jams', function (): void {
    it("tells members who've been around in the last six months about a new jam", function (): void {
        $admin = User::factory()->admin()->create();
        $regular = noticeMember('Jo');
        $regular->person->forceFill(['created_at' => now()->subYear()])->save();
        Attendance::factory()->for(Jam::factory()->create(['starts_on' => now()->subMonth()->toDateString()]))->for($regular->person)->create(['status' => AttendanceStatus::Coming]);
        $newcomer = noticeMember('Ana');
        $lapsed = noticeMember('Lou');
        $lapsed->person->forceFill(['created_at' => now()->subYear()])->save();
        Attendance::factory()->for(Jam::factory()->create(['starts_on' => now()->subMonths(7)->toDateString()]))->for($lapsed->person)->create(['status' => AttendanceStatus::Coming]);
        Person::factory()->create(['name' => 'Guest Dave']);

        $this->actingAs($admin)->postJson(route('api.v1.jams.store'), ['starts_on' => now()->addWeek()->toDateString(), 'name' => 'Saturday jam'])->assertCreated();

        expect(toldTo($regular))->toBe(['Saturday jam is on the sheet, sign-ups open'])
            ->and(toldTo($newcomer))->toBe(['Saturday jam is on the sheet, sign-ups open'])
            ->and(toldTo($lapsed))->toBe([])
            ->and(toldTo($admin))->toBe([]);
    });

    it('tells everyone going or on a part when a jam moves or is cancelled', function (): void {
        $admin = User::factory()->admin()->create();
        [$set, $slot] = priyasSet();
        $jam = $set->jam;
        $jo = noticeMember('Jo');
        $slot->forceFill(['person_id' => $jo->person->id])->save();
        $ana = noticeMember('Ana');
        Attendance::factory()->for($jam)->for($ana->person)->create(['status' => AttendanceStatus::Coming]);
        $notGoing = noticeMember('Lou');
        Attendance::factory()->for($jam)->for($notGoing->person)->notComing()->create();
        $date = now()->addMonths(3)->startOfWeek()->addDays(5);

        $this->actingAs($admin)->patchJson(route('api.v1.jams.update', $jam), ['version' => $jam->version, 'starts_on' => $date->toDateString()])->assertOk();
        expect(toldTo($jo))->toBe(['Friday jam moved to '.$date->format('D j M')])
            ->and(toldTo($ana))->toBe(['Friday jam moved to '.$date->format('D j M')])
            ->and(toldTo($notGoing))->toBe([]);

        $this->actingAs($admin)->deleteJson(route('api.v1.jams.destroy', $jam), ['name' => 'Friday jam'])->assertNoContent();
        expect(toldTo($ana))->toBe(['Friday jam moved to '.$date->format('D j M'), 'Friday jam was cancelled']);
    });
});

describe('new sets', function (): void {
    it('tells everyone active except anyone not going when a set gets its first songs, grouped per jam', function (): void {
        $jam = Jam::factory()->create(['name' => 'Friday jam']);
        $priya = noticeMember('Priya');
        $helper = noticeMember('Hal');
        $sam = noticeMember('Sam');
        $jo = noticeMember('Jo');
        $notGoing = noticeMember('Lou');
        Attendance::factory()->for($jam)->for($notGoing->person)->notComing()->create();
        $pop = Set::factory()->for($jam)->create(['owner_person_id' => $priya->person->id, 'name' => 'Pop set']);
        $pop->collaborators()->attach($helper->person->id);
        $metal = Set::factory()->for($jam)->create(['owner_person_id' => $sam->person->id, 'name' => 'Metal set']);

        foreach (['Valerie', 'Umbrella', 'Toxic', 'Hey Ya'] as $title) {
            $this->actingAs($priya)->postJson(route('api.v1.set-songs.store', $pop), ['song_id' => Song::factory()->create(['title' => $title])->id])->assertOk();
        }

        expect(toldTo($jo))->toBe(['New set at Friday jam: Pop set, with Valerie, Umbrella and 2 more'])
            ->and(toldTo($sam))->toBe(['New set at Friday jam: Pop set, with Valerie, Umbrella and 2 more'])
            ->and(toldTo($notGoing))->toBe([])
            ->and(toldTo($priya))->toBe([])
            ->and(toldTo($helper))->toBe([]);

        $this->actingAs($sam)->postJson(route('api.v1.set-songs.store', $metal), ['song_id' => Song::factory()->create(['title' => 'Painkiller'])->id])->assertOk();

        expect(toldTo($jo))->toBe(['2 new sets at Friday jam: Pop set and Metal set'])
            ->and(toldTo($priya))->toBe(['New set at Friday jam: Metal set, with Painkiller']);

        $this->actingAs($sam)->deleteJson(route('api.v1.sets.destroy', $metal))->assertNoContent();

        expect(toldTo($jo))->toBe(['New set at Friday jam: Pop set, with Valerie, Umbrella and 2 more'])
            ->and(toldTo($priya))->toBe([]);
    });

    it('says nothing new when songs go on a set people have already heard about', function (): void {
        $jam = Jam::factory()->create(['name' => 'Friday jam']);
        $priya = noticeMember('Priya');
        $jo = noticeMember('Jo');
        $set = Set::factory()->for($jam)->create(['owner_person_id' => $priya->person->id, 'name' => 'Pop set']);
        $this->actingAs($priya)->postJson(route('api.v1.set-songs.store', $set), ['song_id' => Song::factory()->create(['title' => 'Valerie'])->id])->assertOk();
        Notice::query()->update(['read_at' => now()]);

        $this->actingAs($priya)->postJson(route('api.v1.set-songs.store', $set), ['song_id' => Song::factory()->create()->id])->assertOk();

        expect(toldTo($jo))->toBe([]);
    });

    it("doesn't tell anyone about sets at a jam that's been and gone", function (): void {
        $priya = noticeMember('Priya');
        $jo = noticeMember('Jo');
        $set = Set::factory()->for(Jam::factory()->finished()->create())->create(['owner_person_id' => $priya->person->id]);

        $this->actingAs(User::factory()->admin()->create())->postJson(route('api.v1.set-songs.store', $set), ['song_id' => Song::factory()->create()->id]);

        expect(toldTo($jo))->toBe([]);
    });
});
