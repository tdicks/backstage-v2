<?php

use App\Models\Notice;
use App\Models\Part;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\SlotAsk;
use App\Models\Song;
use App\Models\SwapAsk;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * Drums clashes with lead guitar and keys. Superstition on Priya's set, with lead guitar, keys,
 * drums and vocals.
 *
 * @return array{priya: User, set: Set, song: SetSong, slots: array<string, Slot>}
 */
function superstition(): array
{
    $drums = Part::query()->where('key', 'drums')->valueOrFail('id');

    foreach (['lead_guitar', 'keys'] as $key) {
        DB::table('part_conflicts')->insert(['part_id' => $drums, 'conflicting_part_id' => Part::query()->where('key', $key)->valueOrFail('id')]);
    }

    $priya = clashMember('Priya');
    $set = Set::factory()->create(['owner_person_id' => $priya->person->id, 'name' => "Priya's set"]);
    $song = SetSong::factory()->for($set)->for(Song::factory()->state(['title' => 'Superstition']))->create();
    $slots = collect(['lead_guitar', 'keys', 'drums', 'vocals'])
        ->mapWithKeys(fn (string $key, int $position): array => [$key => Slot::factory()->for($song)->forPart($key)->free()->create(['position' => $position + 1])])
        ->all();

    return ['priya' => $priya, 'set' => $set, 'song' => $song, 'slots' => $slots];
}

function clashMember(string $name): User
{
    $user = User::factory()->create();
    $user->person->update(['name' => $name]);

    return $user;
}

function holding(User $user, Slot ...$slots): void
{
    foreach ($slots as $slot) {
        $slot->forceFill(['person_id' => $user->person->id])->save();
    }
}

describe('swapping to a part that clashes', function (): void {
    it('offers the swap on the sheet, naming what it would free', function (): void {
        ['slots' => $slots, 'set' => $set] = superstition();
        $sam = clashMember('Sam');
        holding($sam, $slots['lead_guitar'], $slots['keys'], $slots['vocals']);

        $response = $this->actingAs($sam)->getJson(route('api.v1.jams.show', $set->jam_id))->assertOk();
        $drums = collect($response->json('data.sets.0.songs.0.slots'))->firstWhere('id', $slots['drums']->id);

        expect($drums['abilities']['sign_up'])->toBeFalse()
            ->and($drums['abilities']['swap_to'])->toBeTrue()
            ->and($drums['would_free'])->toBe([
                ['id' => $slots['lead_guitar']->id, 'part' => 'Lead guitar'],
                ['id' => $slots['keys']->id, 'part' => 'Keys'],
            ]);
    });

    it('takes the part and frees every clashing part in one write, keeping the rest', function (): void {
        ['slots' => $slots, 'priya' => $priya] = superstition();
        $sam = clashMember('Sam');
        holding($sam, $slots['lead_guitar'], $slots['keys'], $slots['vocals']);

        $this->actingAs($sam)->postJson(route('api.v1.slots.sign-up', $slots['drums']), ['version' => 1, 'swap' => true])
            ->assertOk()
            ->assertJsonPath('data.person.kind', 'you')
            ->assertJsonPath('meta.freed', [
                ['id' => $slots['lead_guitar']->id, 'part' => 'Lead guitar'],
                ['id' => $slots['keys']->id, 'part' => 'Keys'],
            ]);

        expect($slots['lead_guitar']->fresh()->person_id)->toBeNull()
            ->and($slots['keys']->fresh()->person_id)->toBeNull()
            ->and($slots['vocals']->fresh()->person_id)->toBe($sam->person->id)
            ->and(Notice::query()->where('person_id', $priya->person->id)->sole()->text())
            ->toBe('Sam swapped to drums on Superstition, so lead guitar and keys are free');
    });

    it('still refuses a plain sign-up that clashes', function (): void {
        ['slots' => $slots] = superstition();
        $sam = clashMember('Sam');
        holding($sam, $slots['keys']);

        $this->actingAs($sam)->postJson(route('api.v1.slots.sign-up', $slots['drums']), ['version' => 1])->assertForbidden();
        expect($slots['keys']->fresh()->person_id)->toBe($sam->person->id);
    });

    it("doesn't tell the person running the set about their own swap", function (): void {
        ['slots' => $slots, 'priya' => $priya] = superstition();
        holding($priya, $slots['keys']);

        $this->actingAs($priya)->postJson(route('api.v1.slots.sign-up', $slots['drums']), ['version' => 1, 'swap' => true])->assertOk();

        expect(Notice::query()->count())->toBe(0);
    });

    it('undoes the swap, giving back what is still free and naming what is not', function (): void {
        ['slots' => $slots] = superstition();
        $sam = clashMember('Sam');
        $jo = clashMember('Jo');
        holding($sam, $slots['lead_guitar'], $slots['keys']);
        $this->actingAs($sam)->postJson(route('api.v1.slots.sign-up', $slots['drums']), ['version' => 1, 'swap' => true])->assertOk();
        holding($jo, $slots['lead_guitar']);

        $this->actingAs($sam)->postJson(route('api.v1.slots.swap-back', $slots['drums']), [
            'version' => $slots['drums']->fresh()->version,
            'freed' => [$slots['lead_guitar']->id, $slots['keys']->id],
        ])
            ->assertOk()
            ->assertJsonPath('data.person', null)
            ->assertJsonPath('meta.not_back', ['lead guitar (Jo has this part)']);

        expect($slots['keys']->fresh()->person_id)->toBe($sam->person->id)
            ->and($slots['lead_guitar']->fresh()->person_id)->toBe($jo->person->id);
    });

    it("won't put someone back on parts from another song", function (): void {
        ['slots' => $slots] = superstition();
        $sam = clashMember('Sam');
        holding($sam, $slots['drums']);
        $elsewhere = Slot::factory()->forPart('keys')->free()->create();

        $this->actingAs($sam)->postJson(route('api.v1.slots.swap-back', $slots['drums']), ['version' => $slots['drums']->fresh()->version, 'freed' => [$elsewhere->id]])
            ->assertOk();

        expect($elsewhere->fresh()->person_id)->toBeNull();
    });
});

describe('running a set: moving someone', function (): void {
    it('moves them off clashing parts with one notice, and Undo takes it back', function (): void {
        ['slots' => $slots, 'priya' => $priya] = superstition();
        $jo = clashMember('Jo');
        holding($jo, $slots['lead_guitar']);

        $this->actingAs($priya)->postJson(route('api.v1.slots.put-on', $slots['drums']), ['version' => 1, 'person_id' => $jo->person->id])
            ->assertOk()
            ->assertJsonPath('meta.freed', [['id' => $slots['lead_guitar']->id, 'part' => 'Lead guitar']]);

        expect($slots['lead_guitar']->fresh()->person_id)->toBeNull()
            ->and(Notice::query()->where('person_id', $jo->person->id)->sole()->text())->toBe('Priya moved you from lead guitar to drums on Superstition');

        $this->actingAs($priya)->postJson(route('api.v1.slots.swap-back', $slots['drums']), [
            'version' => $slots['drums']->fresh()->version,
            'freed' => [$slots['lead_guitar']->id],
        ])->assertOk()->assertJsonPath('meta.not_back', []);

        expect($slots['lead_guitar']->fresh()->person_id)->toBe($jo->person->id)
            ->and($slots['drums']->fresh()->person_id)->toBeNull()
            ->and(Notice::query()->count())->toBe(0);
    });

    it('suggests people on a clashing part, saying what moving them frees', function (): void {
        ['slots' => $slots, 'priya' => $priya] = superstition();
        $jo = clashMember('Jo');
        $jo->person->parts()->attach(Part::query()->where('key', 'drums')->valueOrFail('id'));
        holding($jo, $slots['lead_guitar']);

        $this->actingAs($priya)->getJson(route('api.v1.slots.picks', $slots['drums']))
            ->assertOk()
            ->assertJsonPath('data.0.person.name', 'Jo')
            ->assertJsonPath('data.0.reason', 'On lead guitar')
            ->assertJsonPath('data.0.frees', 'lead guitar');
    });

    it("lets someone else's set not be moved by a stranger", function (): void {
        ['slots' => $slots] = superstition();
        $sam = clashMember('Sam');
        $jo = clashMember('Jo');
        holding($jo, $slots['drums']);

        $this->actingAs($sam)->postJson(route('api.v1.slots.swap-back', $slots['drums']), ['version' => $slots['drums']->fresh()->version, 'freed' => []])
            ->assertForbidden();
    });
});

describe('asks that would clash', function (): void {
    it('says upfront what saying yes frees, and frees it on yes', function (): void {
        ['slots' => $slots, 'priya' => $priya] = superstition();
        $jo = clashMember('Jo');
        holding($jo, $slots['keys']);

        $this->actingAs($priya)->postJson(route('api.v1.slots.asks.store', $slots['drums']), ['person_id' => $jo->person->id])->assertOk();

        $this->actingAs($jo)->getJson(route('api.v1.home'))->assertJsonPath('data.needs_you.0.would_free', 'keys');

        $ask = SlotAsk::query()->sole();
        $this->actingAs($jo)->postJson(route('api.v1.slot-asks.accept', $ask))->assertOk();

        expect($slots['drums']->fresh()->person_id)->toBe($jo->person->id)
            ->and($slots['keys']->fresh()->person_id)->toBeNull();
    });

    it('lets you ask for a clashing part, and moves you when the holder says yes', function (): void {
        ['slots' => $slots] = superstition();
        $sam = clashMember('Sam');
        $jo = clashMember('Jo');
        holding($sam, $slots['lead_guitar']);
        holding($jo, $slots['drums']);

        $this->actingAs($sam)->postJson(route('api.v1.slots.swap-asks.store', $slots['drums']))
            ->assertOk()
            ->assertJsonPath('data.would_free', [['id' => $slots['lead_guitar']->id, 'part' => 'Lead guitar']]);

        $this->actingAs($jo)->postJson(route('api.v1.swap-asks.accept', SwapAsk::query()->sole()))->assertOk();

        expect($slots['drums']->fresh()->person_id)->toBe($sam->person->id)
            ->and($slots['lead_guitar']->fresh()->person_id)->toBeNull();
    });
});
