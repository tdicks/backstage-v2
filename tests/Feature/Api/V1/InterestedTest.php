<?php

use App\Enums\NoticeType;
use App\Models\Notice;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\SlotInterest;
use App\Models\User;
use App\Notifications\PhoneNotice;
use Illuminate\Support\Facades\Notification;
use NotificationChannels\WebPush\WebPushChannel;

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

describe('when a part you are interested in comes free (agreed 2026-12-21, no head start)', function (): void {
    beforeEach(fn () => Notification::fake());

    it('tells everyone interested on their phone at once, past the Undo, while it stays free', function (): void {
        [$bass, , $jo] = bassAndDrums();
        $sam = interestedMember('Sam');
        $lee = interestedMember('Lee');
        $sam->updatePushSubscription('https://push.example.com/sam', 'key', 'token', 'aes128gcm');
        $lee->updatePushSubscription('https://push.example.com/lee', 'key', 'token', 'aes128gcm');
        SlotInterest::factory()->for($bass)->create(['person_id' => $sam->person->id]);
        SlotInterest::factory()->for($bass)->create(['person_id' => $lee->person->id]);

        $this->actingAs($jo)->postJson(route('api.v1.slots.take-name-off', $bass), ['version' => $bass->version])->assertOk();

        Notification::assertSentTo($sam, PhoneNotice::class, function (PhoneNotice $notice) use ($sam, $bass): bool {
            return $notice->title === 'Bass on '.$bass->setSong->song->title.' is free'
                && str_starts_with((string) $notice->body, 'You said you might play it · ')
                && $notice->url === '/sets/'.$bass->setSong->set_id
                && $notice->delay !== null
                && $notice->shouldSend($sam, WebPushChannel::class);
        });
        Notification::assertSentTo($lee, PhoneNotice::class);

        // Jo's Undo puts the name back before the notice goes: it isn't sent.
        $this->actingAs($jo)->postJson(route('api.v1.slots.sign-up', $bass), ['version' => $bass->fresh()->version])->assertOk();
        Notification::assertSentTo($sam, PhoneNotice::class, fn (PhoneNotice $notice): bool => ! $notice->shouldSend($sam, WebPushChannel::class));
    });

    it('shows the free part in Home’s Requests, with the version to take it', function (): void {
        [$bass, , $jo] = bassAndDrums();
        $sam = interestedMember('Sam');
        SlotInterest::factory()->for($bass)->create(['person_id' => $sam->person->id]);

        $this->actingAs($sam)->getJson(route('api.v1.home'))->assertJsonPath('data.needs_you', []);
        $this->actingAs($jo)->postJson(route('api.v1.slots.take-name-off', $bass), ['version' => $bass->version])->assertOk();

        $this->actingAs($sam)->getJson(route('api.v1.home'))
            ->assertJsonPath('data.needs_you.0.kind', 'free-part')
            ->assertJsonPath('data.needs_you.0.id', $bass->id)
            ->assertJsonPath('data.needs_you.0.from', null)
            ->assertJsonPath('data.needs_you.0.part', 'Bass')
            ->assertJsonPath('data.needs_you.0.version', $bass->fresh()->version);

        $bass->setSong->set->jam->update(['is_taking_names' => false]);
        $this->actingAs($sam)->getJson(route('api.v1.home'))->assertJsonPath('data.needs_you', []);
    });

    it('tells the others when someone takes it, and keeps their interest', function (): void {
        [, $drums] = bassAndDrums();
        $sam = interestedMember('Sam');
        $lee = interestedMember('Lee');
        SlotInterest::factory()->for($drums)->create(['person_id' => $sam->person->id]);
        SlotInterest::factory()->for($drums)->create(['person_id' => $lee->person->id]);

        $this->actingAs($lee)->postJson(route('api.v1.slots.sign-up', $drums), ['version' => $drums->version])->assertOk();

        $notice = Notice::query()->where('person_id', $sam->person->id)->sole();
        expect($notice->type)->toBe(NoticeType::InterestTaken)
            ->and($notice->type->text($notice->data))->toBe('Lee took drums on '.$drums->setSong->song->title)
            ->and(Notice::query()->where('person_id', $lee->person->id)->exists())->toBeFalse()
            ->and(SlotInterest::query()->where('person_id', $sam->person->id)->exists())->toBeTrue();
    });
});
