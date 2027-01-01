<?php

use App\Enums\NoticeType;
use App\Models\Notice;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\SlotInterest;
use App\Models\User;
use App\Notifications\PhoneNotice;
use Illuminate\Console\Scheduling\Schedule;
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
            ->assertJsonPath('data.needs_you.0.version', $bass->fresh()->version)
            ->assertJsonPath('data.needs_you.0.is_still_free', false);

        $bass->setSong->set->jam->update(['is_taking_names' => false]);
        $this->actingAs($sam)->getJson(route('api.v1.home'))->assertJsonPath('data.needs_you', []);
    });

    it('says still free on Home when the part was already free when you said so', function (): void {
        [, $drums] = bassAndDrums();
        $sam = interestedMember('Sam');
        $this->actingAs($sam)->postJson(route('api.v1.slots.interest.store', $drums))->assertOk();

        $this->actingAs($sam)->getJson(route('api.v1.home'))
            ->assertJsonPath('data.needs_you.0.kind', 'free-part')
            ->assertJsonPath('data.needs_you.0.is_still_free', true);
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

describe('the 12:17 reminders (user decision 2026-12-31)', function (): void {
    beforeEach(fn () => Notification::fake());

    /** Drums free on a jam $days away, with Sam interested since $since (and the part free since then). */
    function interestDaysBefore(int $days, string $since = '-2 days'): array
    {
        [, $drums] = bassAndDrums();
        $drums->setSong->set->jam->update(['starts_on' => today((string) config('app.jam_timezone'))->addDays($days)->toDateString()]);
        $drums->forceFill(['updated_at' => now()->modify($since)])->saveQuietly();
        $sam = interestedMember('Sam');
        $sam->updatePushSubscription('https://push.example.com/sam', 'key', 'token', 'aes128gcm');
        $interest = SlotInterest::factory()->for($drums)->create(['person_id' => $sam->person->id, 'created_at' => now()->modify($since)]);

        return [$drums, $sam, $interest];
    }

    it('sends nothing more than 2 weeks before the jam, or before the part has been free a day', function (): void {
        interestDaysBefore(15);
        [, , $fresh] = interestDaysBefore(10, '-3 hours');

        $this->artisan('interest:nudge')->expectsOutput('0 reminders sent')->assertSuccessful();
        expect($fresh->fresh()->nudged_at)->toBeNull();
        Notification::assertNothingSent();
    });

    it('reminds once in the fortnight, again 3 days before, then never', function (): void {
        [$drums, $sam, $interest] = interestDaysBefore(10);

        $this->artisan('interest:nudge')->expectsOutput('1 reminders sent');
        Notification::assertSentTo($sam, PhoneNotice::class, fn (PhoneNotice $notice): bool => $notice->title === 'Drums on '.$drums->setSong->song->title.' is still free'
            && str_starts_with((string) $notice->body, 'You said you might play it')
            && $notice->shouldSend($sam, WebPushChannel::class));

        $this->artisan('interest:nudge')->expectsOutput('0 reminders sent');

        $this->travel(7)->days();
        $this->artisan('interest:nudge')->expectsOutput('1 reminders sent');
        expect($interest->fresh()->nudged_again_at)->not->toBeNull();

        $this->travel(1)->days();
        $this->artisan('interest:nudge')->expectsOutput('0 reminders sent');
    });

    it('sends the first and no second the same day when interest comes late', function (): void {
        interestDaysBefore(2);

        $this->artisan('interest:nudge')->expectsOutput('1 reminders sent');
        $this->artisan('interest:nudge')->expectsOutput('0 reminders sent');
    });

    it('leaves a taken part alone', function (): void {
        [$drums] = interestDaysBefore(10);
        $drums->forceFill(['person_id' => interestedMember('Lee')->person->id, 'updated_at' => now()->subDays(2)])->saveQuietly();

        $this->artisan('interest:nudge')->expectsOutput('0 reminders sent');
    });

    it('runs at 12:17 London time', function (): void {
        $event = collect(app(Schedule::class)->events())->first(fn ($event) => str_contains((string) $event->command, 'interest:nudge'));

        expect($event->expression)->toBe('17 12 * * *')->and($event->timezone)->toBe(config('app.jam_timezone'));
    });
});

describe('interest lasts for that song at that jam (agreed 2026-12-21)', function (): void {
    it('goes when the jam finishes', function (): void {
        [, $drums] = bassAndDrums();
        SlotInterest::factory()->for($drums)->create(['person_id' => interestedMember('Sam')->person->id]);
        $drums->setSong->set->jam->update(['starts_on' => today()->subDay()->toDateString()]);

        $this->artisan('jams:close-past')->assertSuccessful();

        expect(SlotInterest::query()->count())->toBe(0);
    });

    it('goes when the set is taken off its jam', function (): void {
        [, $drums] = bassAndDrums();
        SlotInterest::factory()->for($drums)->create(['person_id' => interestedMember('Sam')->person->id]);
        $set = $drums->setSong->set;
        $owner = User::query()->whereHas('person', fn ($person) => $person->whereKey($set->owner_person_id))->sole();

        $this->actingAs($owner)->deleteJson(route('api.v1.sets.jam.destroy', $set))->assertOk();

        expect(SlotInterest::query()->count())->toBe(0);
    });

    it('is not offered on Home once the song has been played', function (): void {
        [, $drums] = bassAndDrums();
        $sam = interestedMember('Sam');
        SlotInterest::factory()->for($drums)->create(['person_id' => $sam->person->id]);
        $this->actingAs($sam)->getJson(route('api.v1.home'))->assertJsonCount(1, 'data.needs_you');

        $drums->setSong->forceFill(['played_at' => now()])->save();

        $this->actingAs($sam)->getJson(route('api.v1.home'))->assertJsonPath('data.needs_you', []);
    });

    it('keeps a planned set in view for someone interested after it stops looking for performers', function (): void {
        $set = Set::factory()->planned()->create(['is_looking_for_performers' => true]);
        $drums = Slot::factory()->for(SetSong::factory()->for($set))->forPart('drums')->create();
        $sam = interestedMember('Sam');
        $lee = interestedMember('Lee');
        SlotInterest::factory()->for($drums)->create(['person_id' => $sam->person->id]);

        $set->update(['is_looking_for_performers' => false]);

        $this->actingAs($sam)->getJson(route('api.v1.sets.show', $set))->assertOk();
        $this->actingAs($lee)->getJson(route('api.v1.sets.show', $set))->assertNotFound();
        expect(collect($this->actingAs($sam)->getJson(route('api.v1.sets.index', ['filter' => 'planned']))->json('data'))->pluck('id')->all())->toContain($set->id);
    });
});
