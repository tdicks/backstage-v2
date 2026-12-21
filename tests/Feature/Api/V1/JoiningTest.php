<?php

use App\Models\Notice;
use App\Models\User;
use App\Notifications\Account\ChooseNewPassword;
use App\Notifications\Account\ConfirmEmail;
use App\Support\Invites;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\URL;

beforeEach(fn () => Notification::fake());

function confirmLink(User $user, ?string $email = null): string
{
    return URL::temporarySignedRoute('email.confirm', now()->addDay(), ['user' => $user->id, 'hash' => sha1($email ?? $user->email)]);
}

describe('joining on your own', function (): void {
    it("can't use Backstage until the email is confirmed", function (): void {
        $user = User::factory()->unverified()->create();

        $this->actingAs($user)->getJson(route('api.v1.home'))
            ->assertForbidden()
            ->assertJsonPath('reason', 'email_unconfirmed');
        $this->actingAs($user)->getJson(route('api.v1.me'))->assertOk()->assertJsonPath('data.locked', true);
        $this->actingAs($user)->getJson(route('api.v1.parts.index'))->assertOk();
        $this->actingAs($user)->putJson(route('api.v1.me.parts.update'), ['part_ids' => []])->assertOk();
    });

    it('sends the link again, or to a corrected address', function (): void {
        $user = User::factory()->unverified()->create(['email' => 'sam@exmaple.com']);

        $this->actingAs($user)->postJson(route('api.v1.me.email.confirmation'))->assertAccepted();
        Notification::assertSentToTimes($user, ConfirmEmail::class, 1);

        $this->travel(2)->minutes();
        $this->actingAs($user)->putJson(route('api.v1.me.email.update'), ['email' => 'sam@example.com'])
            ->assertOk()
            ->assertJsonPath('data.email', 'sam@example.com')
            ->assertJsonPath('data.pending_email', null);
        Notification::assertSentToTimes($user->fresh(), ConfirmEmail::class, 2);
    });

    it('waits a minute between sends', function (): void {
        $user = User::factory()->unverified()->create();

        $this->actingAs($user)->postJson(route('api.v1.me.email.confirmation'))->assertAccepted();
        $this->actingAs($user)->postJson(route('api.v1.me.email.confirmation'))->assertTooManyRequests();
    });

    it('confirms from the emailed link, logging in on that device', function (): void {
        $user = User::factory()->unverified()->create();

        $this->get(confirmLink($user))->assertRedirect('/?confirmed=1');

        expect($user->fresh()->isConfirmed())->toBeTrue();
        $this->assertAuthenticatedAs($user);
    });

    it("doesn't confirm from a link that's run out or was for another address", function (): void {
        $user = User::factory()->unverified()->create();

        $link = confirmLink($user);
        $this->travel(2)->days();
        $this->get($link)->assertRedirect('/confirm-email?link=expired');
        $this->travelBack();
        $this->get(confirmLink($user, 'someone@else.com'))->assertRedirect('/confirm-email?link=expired');

        expect($user->fresh()->isConfirmed())->toBeFalse();
        $this->assertGuest();
    });

    it("isn't offered in Who's playing? or told anything until confirmed", function (): void {
        $waiting = User::factory()->unverified()->create(['name' => 'Waiting Wendy']);
        $waiting->person->forceFill(['name' => 'Waiting Wendy'])->save();

        $this->actingAs(User::factory()->create())->getJson(route('api.v1.people.index', ['search' => 'Wendy']))
            ->assertOk()
            ->assertJsonCount(0, 'data');
    });
});

describe('joining with an invite', function (): void {
    it('gets straight in without a password, tells the inviter, and asks for the email to be confirmed later', function (): void {
        $jo = User::factory()->create(['name' => 'Jo Bloggs']);
        $jo->person->forceFill(['name' => 'Jo Bloggs'])->save();
        $token = app(Invites::class)->for($jo)['token'];

        $this->getJson(route('api.v1.invites.show', $token))->assertOk()->assertJsonPath('data.name', 'Jo Bloggs');
        $this->postJson(route('api.v1.register'), ['name' => 'Sam', 'email' => 'sam@example.com', 'invite' => $token])
            ->assertCreated()
            ->assertJsonPath('data.email_confirmed', false)
            ->assertJsonPath('data.locked', false)
            ->assertJsonPath('data.has_password', false)
            ->assertJsonPath('data.can_invite', false);

        $sam = User::query()->where('email', 'sam@example.com')->sole();
        expect($sam->invited_by_user_id)->toBe($jo->id)
            ->and(Notice::query()->where('person_id', $jo->person->id)->sole()->text())->toBe('Sam joined with your invite');
        Notification::assertSentTo($sam, ConfirmEmail::class, fn (ConfirmEmail $email): bool => $email->toMail($sam)->subject === 'Confirm your email for Backstage');
        $this->getJson(route('api.v1.home'))->assertOk();
    });

    it("can't log in with a password until one is chosen, only with an emailed link", function (): void {
        $sam = User::factory()->invitedBy(User::factory()->create())->create(['email' => 'sam@example.com', 'password' => null]);

        $this->postJson(route('api.v1.login'), ['email' => 'sam@example.com', 'password' => ''])->assertUnprocessable();
        $this->postJson(route('api.v1.login'), ['email' => 'sam@example.com', 'password' => 'anything at all'])->assertUnprocessable();
        $this->assertGuest();

        $this->postJson(route('api.v1.password.forgot'), ['email' => 'sam@example.com'])->assertAccepted();
        Notification::assertSentTo($sam, ChooseNewPassword::class, fn (ChooseNewPassword $email): bool => $email->toMail($sam)->subject === 'Log in to Backstage');
    });

    it('chooses a password later without being asked for a current one', function (): void {
        $sam = User::factory()->invitedBy(User::factory()->create())->create(['password' => null]);

        $this->actingAs($sam)->getJson(route('api.v1.me'))->assertJsonPath('data.has_password', false);
        $this->actingAs($sam)->putJson(route('api.v1.me.password.update'), ['password' => 'a new password'])->assertOk();

        expect(Hash::check('a new password', $sam->fresh()->password))->toBeTrue();
        $this->actingAs($sam->fresh())->putJson(route('api.v1.me.password.update'), ['password' => 'another one'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['current_password' => 'Put your current password.']);
    });

    it('has two weeks to confirm, then waits on the email like everyone else', function (): void {
        $sam = User::factory()->invitedBy(User::factory()->create())->create();

        $this->travel(13)->days();
        $this->actingAs($sam)->getJson(route('api.v1.home'))->assertOk();
        $this->travel(2)->days();
        $this->actingAs($sam)->getJson(route('api.v1.home'))->assertForbidden()->assertJsonPath('reason', 'email_unconfirmed');
    });

    it("refuses an invite that's run out, in plain words", function (): void {
        $token = app(Invites::class)->for(User::factory()->create())['token'];
        // An invite made in the small hours lasts up to 26 hours, so one day isn't always enough.
        $this->travel(2)->days();

        $this->getJson(route('api.v1.invites.show', $token))->assertNotFound();
        $this->postJson(route('api.v1.register'), ['name' => 'Sam', 'email' => 'sam@example.com', 'invite' => $token])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['invite']);
        expect(User::query()->where('email', 'sam@example.com')->exists())->toBeFalse();
    });

    it("refuses a code that's been tampered with, or from a member who can't invite", function (): void {
        $jo = User::factory()->create();
        $token = app(Invites::class)->for($jo)['token'];

        $this->getJson(route('api.v1.invites.show', $token.'x'))->assertNotFound();
        $jo->forceFill(['can_invite' => false])->save();
        $this->getJson(route('api.v1.invites.show', $token))->assertNotFound();
    });
});

describe('inviting', function (): void {
    it("gives a member tonight's link, the same for everyone they show it to, until 4am", function (): void {
        $this->travelTo(now('Europe/London')->setDate(2027, 1, 15)->setTime(21, 30));
        $jo = User::factory()->create();

        $first = $this->actingAs($jo)->getJson(route('api.v1.me.invite'))->assertOk()->json('data');
        $this->travel(2)->hours();
        $second = $this->actingAs($jo)->getJson(route('api.v1.me.invite'))->json('data');

        expect($first['url'])->toBe($second['url'])
            ->and($first['url'])->toStartWith(url('/join').'?invite=')
            ->and($first['expires_at'])->toBe('2027-01-16T04:00:00+00:00');
    });

    it('needs a confirmed email to invite', function (): void {
        $sam = User::factory()->invitedBy(User::factory()->create())->create();

        $this->actingAs($sam)->getJson(route('api.v1.me.invite'))->assertForbidden();
    });
});
