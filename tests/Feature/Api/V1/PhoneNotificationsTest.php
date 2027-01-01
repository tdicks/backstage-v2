<?php

use App\Enums\NoticeGroup;
use App\Models\Jam;
use App\Models\Notice;
use App\Models\Set;
use App\Models\SetSong;
use App\Models\Slot;
use App\Models\SlotAsk;
use App\Models\Song;
use App\Models\User;
use App\Notifications\PhoneNotice;
use Illuminate\Support\Facades\Notification;
use NotificationChannels\WebPush\WebPushChannel;

/** A member with a phone signed up for notifications. */
function withPhone(string $name): User
{
    $user = User::factory()->create();
    $user->person->update(['name' => $name]);
    $user->updatePushSubscription('https://push.example.com/'.$name, 'key', 'token', 'aes128gcm');

    return $user;
}

/**
 * Valerie on Priya's set at Friday jam, with Jo on bass and keys free.
 *
 * @return array{0: Slot, 1: Slot, 2: User, 3: User}
 */
function phoneSheet(): array
{
    $priya = withPhone('Priya');
    $jo = withPhone('Jo');
    $set = Set::factory()->for(Jam::factory()->create(['name' => 'Friday jam']))->create(['owner_person_id' => $priya->person->id, 'name' => "Priya's set"]);
    $setSong = SetSong::factory()->for($set)->for(Song::factory()->create(['title' => 'Valerie']))->create();
    $bass = Slot::factory()->for($setSong)->forPart('bass')->takenBy($jo->person)->create(['position' => 1]);
    $keys = Slot::factory()->for($setSong)->forPart('keys')->free()->create(['position' => 2]);

    return [$bass, $keys, $priya, $jo];
}

beforeEach(fn () => Notification::fake());

describe('settings', function (): void {
    it('lists the four groups with what goes to your phone, and the key a phone needs', function (): void {
        config(['webpush.vapid.public_key' => 'BPublicKey']);

        $this->actingAs(User::factory()->create())->getJson(route('api.v1.me.notifications.show'))
            ->assertOk()
            ->assertJsonPath('data.*.group', ['asks', 'parts', 'sets', 'jams'])
            ->assertJsonPath('data.*.phone', [true, true, true, true])
            ->assertJsonPath('data.0.label', 'Asks for you')
            ->assertJsonPath('meta.push_public_key', 'BPublicKey');
    });

    it('turns a group on or off', function (): void {
        $user = User::factory()->create();

        $this->actingAs($user)->putJson(route('api.v1.me.notifications.update'), ['group' => 'sets', 'phone' => false])
            ->assertOk()
            ->assertJsonPath('data.2.phone', false);
        $this->actingAs($user)->putJson(route('api.v1.me.notifications.update'), ['group' => 'sets', 'phone' => true])
            ->assertJsonPath('data.2.phone', true);
        $this->actingAs($user)->putJson(route('api.v1.me.notifications.update'), ['group' => 'jams', 'phone' => false])
            ->assertJsonPath('data.3.phone', false);

        expect($user->fresh()->wantsOnPhone(NoticeGroup::Sets))->toBeTrue()
            ->and($user->fresh()->wantsOnPhone(NoticeGroup::Jams))->toBeFalse();
    });

    it('registers a phone, and moves it when someone else signs in on it', function (): void {
        $jo = User::factory()->create();
        $sam = User::factory()->create();
        $phone = ['endpoint' => 'https://push.example.com/abc', 'keys' => ['p256dh' => 'key', 'auth' => 'token'], 'content_encoding' => 'aes128gcm'];

        $this->actingAs($jo)->postJson(route('api.v1.me.push-subscriptions.store'), $phone)->assertNoContent();
        $this->actingAs($sam)->postJson(route('api.v1.me.push-subscriptions.store'), $phone)->assertNoContent();

        expect($jo->pushSubscriptions()->count())->toBe(0)->and($sam->pushSubscriptions()->count())->toBe(1);

        $this->actingAs($sam)->deleteJson(route('api.v1.me.push-subscriptions.destroy', ['endpoint' => $phone['endpoint']]))->assertNoContent();
        expect($sam->pushSubscriptions()->count())->toBe(0);
    });

    it('only takes https endpoints', function (): void {
        $this->actingAs(User::factory()->create())
            ->postJson(route('api.v1.me.push-subscriptions.store'), ['endpoint' => 'http://push.example.com/abc', 'keys' => ['p256dh' => 'k', 'auth' => 't']])
            ->assertUnprocessable();
    });
});

describe('sending', function (): void {
    it('sends an ask for your part to your phone a minute later', function (): void {
        [$bass, , , $jo] = phoneSheet();
        $sam = withPhone('Sam');

        $this->actingAs($sam)->postJson(route('api.v1.slots.swap-asks.store', $bass))->assertOk();

        Notification::assertSentTo($jo, PhoneNotice::class, function (PhoneNotice $notice) use ($jo): bool {
            $message = $notice->toWebPush($jo, $notice)->toArray();

            return $notice->title === 'Sam asked for your bass'
                && $notice->body === "Valerie, in Priya's set at Friday jam"
                && $message['data'] === ['url' => '/']
                && $notice->delay !== null
                && $notice->via($jo) === [WebPushChannel::class];
        });
    });

    it("doesn't buzz anyone for an ask withdrawn before it went", function (): void {
        [, $keys, $priya] = phoneSheet();
        $ana = withPhone('Ana');

        $this->actingAs($priya)->postJson(route('api.v1.slots.asks.store', $keys), ['person_id' => $ana->person->id])->assertOk();
        $ask = SlotAsk::query()->sole();
        $notice = Notification::sent($ana, PhoneNotice::class)->sole();
        expect($notice->title)->toBe('Priya asked you to play keys')
            ->and($notice->shouldSend($ana, WebPushChannel::class))->toBeTrue();

        $this->actingAs($priya)->deleteJson(route('api.v1.slot-asks.destroy', $ask))->assertOk();
        expect($notice->shouldSend($ana, WebPushChannel::class))->toBeFalse();
    });

    it('sends notices to phones for groups that are on, and opens the set’s page', function (): void {
        [$bass, , $priya, $jo] = phoneSheet();

        $this->actingAs($priya)->postJson(route('api.v1.slots.take-name-off', $bass), ['version' => $bass->version])->assertOk();

        Notification::assertSentTo($jo, PhoneNotice::class, fn (PhoneNotice $notice): bool => $notice->title === 'Priya removed you from bass on Valerie'
            && $notice->body === "Priya's set · Friday jam"
            && $notice->url === '/sets/'.$bass->setSong->set_id
            && $notice->delay !== null);
    });

    it("doesn't buzz anyone for a jam undone before the Undo went, and uses its name by then", function (): void {
        $admin = User::factory()->admin()->create();
        $jo = withPhone('Jo');

        $this->actingAs($admin)->postJson(route('api.v1.jams.store'), ['starts_on' => now()->addWeek()->toDateString(), 'name' => 'Friday jam'])->assertCreated();
        $jam = Jam::query()->sole();
        $notice = Notification::sent($jo, PhoneNotice::class)->sole();
        expect($notice->delay)->not->toBeNull()
            ->and($notice->shouldSend($jo, WebPushChannel::class))->toBeTrue();

        $jam->update(['name' => 'Blues night']);
        expect($notice->toWebPush($jo, $notice)->toArray()['title'])->toBe('Blues night is on the sheet, sign-ups open');

        $this->actingAs($admin)->deleteJson(route('api.v1.jams.destroy', $jam), ['name' => 'Blues night'])->assertSuccessful();
        expect($notice->shouldSend($jo, WebPushChannel::class))->toBeFalse();
    });

    it('keeps groups that are off, and people without a phone, to Home', function (): void {
        [$bass, $keys, $priya, $jo] = phoneSheet();
        $ana = User::factory()->create();
        $priya->setOnPhone(NoticeGroup::Sets, false);

        $this->actingAs($ana)->postJson(route('api.v1.slots.sign-up', $keys), ['version' => $keys->version])->assertOk();
        $jo->setOnPhone(NoticeGroup::Parts, false);
        $this->actingAs($priya)->postJson(route('api.v1.slots.take-name-off', $bass), ['version' => $bass->version])->assertOk();
        $this->actingAs($priya)->postJson(route('api.v1.slots.put-on', $bass), ['version' => $bass->fresh()->version, 'person_id' => $ana->person->id])->assertOk();

        Notification::assertNothingSent();
        expect(Notice::query()->count())->toBe(3);
    });

    it('sends sign-ups on your set', function (): void {
        [, $keys, $priya] = phoneSheet();

        $this->actingAs(User::factory()->create())->postJson(route('api.v1.slots.sign-up', $keys), ['version' => $keys->version])->assertOk();

        Notification::assertSentTo($priya, PhoneNotice::class);
    });

    it('sends a new set once, not again for each song that joins it', function (): void {
        [$bass, , $priya, $jo] = phoneSheet();
        $set = Set::factory()->for($bass->setSong->set->jam)->create(['owner_person_id' => $priya->person->id, 'name' => 'Pop set']);

        foreach (['Umbrella', 'Toxic'] as $title) {
            $this->actingAs($priya)->postJson(route('api.v1.set-songs.store', $set), ['song_id' => Song::factory()->create(['title' => $title])->id])->assertOk();
        }

        Notification::assertSentToTimes($jo, PhoneNotice::class, 1);
        Notification::assertSentTo($jo, PhoneNotice::class, fn (PhoneNotice $notice): bool => $notice->title === 'New set at '.$set->jam->name.': Pop set, with Umbrella'
            && $notice->body === $set->jam->name
            && $notice->url === '/jams/'.$set->jam_id);
    });
});

describe('a set going on stage (user decision 2027-01-01)', function (): void {
    /**
     * Priya's set at tonight's Friday jam with Jo on bass for Valerie and Kim helping run it, and an admin running the night.
     *
     * @return array{0: Jam, 1: Set, 2: User, 3: User, 4: User, 5: User}
     */
    function onStageSheet(): array
    {
        [$bass, , $priya, $jo] = phoneSheet();
        $set = $bass->setSong->set;
        $set->jam->forceFill(['status' => 'in_session', 'starts_on' => today()->toDateString()])->save();
        $kim = withPhone('Kim');
        $set->collaborators()->attach($kim->person);
        SetSong::factory()->for($set)->create(['position' => 2]);

        return [$set->jam, $set, $priya, $jo, $kim, User::factory()->admin()->create()];
    }

    it('tells everyone on it and whoever runs it when the host starts it, once the Undo has gone', function (): void {
        [$jam, $set, $priya, $jo, $kim, $admin] = onStageSheet();

        $this->actingAs($admin)->postJson(route('api.v1.tonight.start-set', [$jam, $set]))->assertOk();

        Notification::assertSentTo($jo, PhoneNotice::class, fn (PhoneNotice $notice): bool => $notice->title === "Priya's set is on stage"
            && $notice->body === 'You’re on bass for Valerie · Friday jam'
            && $notice->url === '/jams/'.$jam->id
            && $notice->delay !== null
            && $notice->shouldSend($jo, WebPushChannel::class));
        foreach ([$priya, $kim] as $runner) {
            Notification::assertSentTo($runner, PhoneNotice::class, fn (PhoneNotice $notice): bool => $notice->title === 'Your set is on stage'
                && $notice->body === "Priya's set · 2 songs · Friday jam");
        }
        Notification::assertNotSentTo($admin, PhoneNotice::class);
    });

    it('sends nothing once Undo has taken it off stage', function (): void {
        [$jam, $set, , $jo, , $admin] = onStageSheet();

        $this->actingAs($admin)->postJson(route('api.v1.tonight.start-set', [$jam, $set]))->assertOk();
        $this->actingAs($admin)->deleteJson(route('api.v1.tonight.clear-stage', $jam))->assertOk();

        Notification::assertSentTo($jo, PhoneNotice::class, fn (PhoneNotice $notice): bool => ! $notice->shouldSend($jo, WebPushChannel::class));
    });

    it('tells them when the host puts it on now, but not whoever put it on', function (): void {
        [$jam, $set, $priya, $jo, , $admin] = onStageSheet();
        $admin->person->update(['name' => 'Sam']);
        Slot::factory()->for($set->setSongs()->orderBy('position')->first())->forPart('vocals')->takenBy($admin->person)->create(['position' => 3]);

        $this->actingAs($admin)->postJson(route('api.v1.tonight.on-now', [$jam, $set]))->assertOk();

        Notification::assertSentTo($jo, PhoneNotice::class, fn (PhoneNotice $notice): bool => $notice->title === "Priya's set is on stage");
        Notification::assertNotSentTo($admin, PhoneNotice::class);
    });

    it('leaves it out for anyone who turned Your parts off', function (): void {
        [$jam, $set, , $jo, , $admin] = onStageSheet();
        $this->actingAs($jo)->putJson(route('api.v1.me.notifications.update'), ['group' => 'parts', 'phone' => false])->assertOk();

        $this->actingAs($admin)->postJson(route('api.v1.tonight.start-set', [$jam, $set]))->assertOk();

        Notification::assertNotSentTo($jo, PhoneNotice::class);
    });
});
