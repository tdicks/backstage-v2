<?php

use App\Models\User;
use App\Notifications\Account\ChooseNewPassword;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Password;

beforeEach(fn () => Notification::fake());

describe('forgotten password', function (): void {
    it('emails a link to log in and choose a password, answering the same either way', function (): void {
        $sam = User::factory()->create(['email' => 'sam@example.com']);

        $known = $this->postJson(route('api.v1.password.forgot'), ['email' => 'Sam@Example.com'])->assertAccepted()->json('message');
        $unknown = $this->postJson(route('api.v1.password.forgot'), ['email' => 'nobody@example.com'])->assertAccepted()->json('message');

        expect($known)->toBe($unknown);
        Notification::assertSentTo($sam, ChooseNewPassword::class, fn (ChooseNewPassword $email): bool => str_starts_with(
            (string) $email->toMail($sam)->viewData['url'],
            url('/reset-password').'?token=',
        ));
    });

    it('chooses a new password from the link, logging in here and out everywhere else', function (): void {
        $sam = User::factory()->unverified()->create(['email' => 'sam@example.com']);
        DB::table('sessions')->insert(['id' => 'other-phone', 'user_id' => $sam->id, 'payload' => '', 'last_activity' => now()->getTimestamp()]);
        $token = Password::broker()->createToken($sam);

        $this->postJson(route('api.v1.password.reset'), ['token' => $token, 'email' => 'sam@example.com', 'password' => 'a new password'])
            ->assertOk()
            ->assertJsonPath('data.email_confirmed', true);

        expect(Hash::check('a new password', $sam->fresh()->password))->toBeTrue()
            ->and(DB::table('sessions')->where('id', 'other-phone')->exists())->toBeFalse();
        $this->assertAuthenticatedAs($sam);

        $this->postJson(route('api.v1.password.reset'), ['token' => $token, 'email' => 'sam@example.com', 'password' => 'another one'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['token' => 'That link has run out.']);
    });

    it("refuses a link that's run out", function (): void {
        $sam = User::factory()->create(['email' => 'sam@example.com']);
        $token = Password::broker()->createToken($sam);
        $this->travel(61)->minutes();

        $this->postJson(route('api.v1.password.reset'), ['token' => $token, 'email' => 'sam@example.com', 'password' => 'a new password'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['token']);
    });
});

describe('changing your password', function (): void {
    it('asks for the current one first', function (): void {
        $sam = User::factory()->create();

        $this->actingAs($sam)->putJson(route('api.v1.me.password.update'), ['current_password' => 'wrong', 'password' => 'a new password'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['current_password' => "That isn't your current password."]);

        $this->actingAs($sam)->putJson(route('api.v1.me.password.update'), ['current_password' => 'password', 'password' => 'a new password'])->assertOk();
        expect(Hash::check('a new password', $sam->fresh()->password))->toBeTrue();
    });
});

it('writes the account emails in plain words with one button', function (): void {
    $sam = User::factory()->create(['name' => 'Sam Taylor']);

    $html = (string) (new ChooseNewPassword('token123'))->toMail($sam)->render();

    expect($html)->toContain('Hi Sam,')
        ->toContain('Log in')
        ->toContain('token=token123')
        ->toContain('The link works once, for an hour.');
});
