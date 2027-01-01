<?php

use App\Actions\Sheet\SignUp;
use App\Exceptions\StaleVersion;
use App\Models\Jam;
use App\Models\Part;
use App\Models\Person;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Exceptions;
use Illuminate\Testing\TestResponse;

function freeSlot(string $part = 'bass', ?Set $set = null): Slot
{
    $setSong = SetSong::factory()->for($set ?? Set::factory())->create();

    return Slot::factory()->for($setSong)->forPart($part)->free()->create();
}

function signUp(User $user, Slot $slot, ?int $version = null): TestResponse
{
    return test()->actingAs($user)->postJson(route('api.v1.slots.sign-up', $slot), ['version' => $version ?? $slot->version]);
}

describe('signing up', function (): void {
    it('puts your name in a free slot', function (): void {
        $user = User::factory()->create();
        $slot = freeSlot();

        signUp($user, $slot)
            ->assertOk()
            ->assertJsonPath('data.person.kind', 'you')
            ->assertJsonPath('data.person.id', $user->person->id)
            ->assertJsonPath('data.version', $slot->version + 1)
            ->assertJsonPath('data.abilities', ['sign_up' => false, 'swap_to' => false, 'take_name_off' => true, 'ask_to_swap' => false, 'show_interest' => false]);

        expect($slot->fresh()->person_id)->toBe($user->person->id);
    });

    it('tells the second person who got there first', function (): void {
        $first = User::factory()->create(['name' => 'Sam']);
        $second = User::factory()->create();
        $slot = freeSlot();

        signUp($first, $slot)->assertOk();

        signUp($second, $slot)
            ->assertConflict()
            ->assertJsonPath('message', 'Sam got there first.')
            ->assertJsonPath('data.person.name', 'Sam')
            ->assertJsonPath('data.person.kind', 'someone')
            ->assertJsonPath('data.abilities.sign_up', false);

        expect($slot->fresh()->person_id)->toBe($first->person->id);
    });

    it('lets only one of two simultaneous taps win, decided by the database', function (): void {
        $slot = freeSlot();
        $seenBySecond = Slot::query()->findOrFail($slot->id);
        signUp(User::factory()->create(['name' => 'Sam']), $slot)->assertOk();

        expect(fn () => app(SignUp::class)->handle(User::factory()->create(), $seenBySecond, $seenBySecond->version))
            ->toThrow(StaleVersion::class, 'Sam got there first.');
    });

    it('answers 409 with the current slot when the version is stale', function (): void {
        $slot = freeSlot();
        $seen = $slot->version;
        $slot->touch();
        $slot->forceFill(['position' => $slot->position + 1])->save();

        signUp(User::factory()->create(), $slot, $seen)
            ->assertConflict()
            ->assertJsonPath('data.version', $seen + 1)
            ->assertJsonPath('data.person', null);
    });

    it("doesn't log a stale version: it's an expected answer, not a fault", function (): void {
        Exceptions::fake();
        $slot = freeSlot();
        $seen = $slot->version;
        $slot->forceFill(['position' => $slot->position + 1])->save();

        signUp(User::factory()->create(), $slot, $seen)->assertConflict();

        Exceptions::assertNothingReported();
    });

    it('lets you play several parts on a song but never the same part twice', function (): void {
        $user = User::factory()->create();
        $setSong = SetSong::factory()->create();
        Slot::factory()->for($setSong)->forPart('bass')->takenBy($user->person)->create();
        $vocals = Slot::factory()->for($setSong)->forPart('vocals')->free()->create();
        $secondBass = Slot::factory()->for($setSong)->forPart('bass')->free()->create();

        signUp($user, $vocals)->assertOk();

        signUp($user, $secondBass)
            ->assertForbidden()
            ->assertJsonPath('message', "You're already down for Bass on this song.");
    });

    it("won't combine parts that clash on one song", function (): void {
        $user = User::factory()->create();
        $setSong = SetSong::factory()->create();
        $drums = Part::query()->where('key', 'drums')->sole();
        $vocals = Part::query()->where('key', 'vocals')->sole();
        DB::table('part_conflicts')->insert(['part_id' => $drums->id, 'conflicting_part_id' => $vocals->id]);
        Slot::factory()->for($setSong)->forPart('vocals')->takenBy($user->person)->create();
        $slot = Slot::factory()->for($setSong)->forPart('drums')->free()->create();

        signUp($user, $slot)
            ->assertForbidden()
            ->assertJsonPath('message', "You're on Vocals for this song, which doesn't go with Drums.");
    });

    it("refuses when the set or jam isn't taking names, or the jam has finished", function (Set $set): void {
        signUp(User::factory()->create(), freeSlot(set: $set))->assertForbidden();
    })->with([
        'set not taking names' => fn () => Set::factory()->notTakingNames()->create(),
        'jam not taking names' => fn () => Set::factory()->for(Jam::factory()->notTakingNames())->create(),
        'jam finished' => fn () => Set::factory()->for(Jam::factory()->finished())->create(),
    ]);

    it('lets members sign up on a set imported from v1 as request-only, since v2 has no way to ask to join yet', function (): void {
        signUp(User::factory()->create(), freeSlot(set: Set::factory()->askToJoin()->create()))->assertOk();
    });

    it('lets a set owner put their own name down even when the set is not taking names', function (): void {
        $owner = User::factory()->create();
        $set = Set::factory()->notTakingNames()->create(['owner_person_id' => $owner->person->id]);

        signUp($owner, freeSlot(set: $set))->assertOk();
    });

    it('needs a version and a login', function (): void {
        $slot = freeSlot();

        test()->postJson(route('api.v1.slots.sign-up', $slot), ['version' => 1])->assertUnauthorized();
        test()->actingAs(User::factory()->create())->postJson(route('api.v1.slots.sign-up', $slot))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('version');
    });
});

describe('taking your name off', function (): void {
    it('frees your slot', function (): void {
        $user = User::factory()->create();
        $slot = Slot::factory()->forPart('bass')->takenBy($user->person)->create();

        test()->actingAs($user)->postJson(route('api.v1.slots.take-name-off', $slot), ['version' => $slot->version])
            ->assertOk()
            ->assertJsonPath('data.person', null)
            ->assertJsonPath('data.abilities', ['sign_up' => true, 'swap_to' => false, 'take_name_off' => false, 'ask_to_swap' => false, 'show_interest' => true]);

        expect($slot->fresh()->person_id)->toBeNull();
    });

    it("won't take someone else's name off", function (): void {
        $slot = Slot::factory()->forPart('bass')->takenBy(Person::factory()->account()->create())->create();

        test()->actingAs(User::factory()->create())->postJson(route('api.v1.slots.take-name-off', $slot), ['version' => $slot->version])
            ->assertForbidden()
            ->assertJsonPath('message', "That's not your name.");
    });

    it('answers 409 when the slot changed since you looked', function (): void {
        $user = User::factory()->create();
        $slot = Slot::factory()->forPart('bass')->takenBy($user->person)->create();

        test()->actingAs($user)->postJson(route('api.v1.slots.take-name-off', $slot), ['version' => $slot->version + 5])
            ->assertConflict()
            ->assertJsonPath('data.person.kind', 'you');
    });
});
