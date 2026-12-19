<?php

use App\Models\Part;
use App\Models\User;
use App\Notifications\Account\ConfirmEmail;
use Illuminate\Support\Facades\Notification;

describe('joining Backstage', function (): void {
    it('creates an ordinary member, logs them in and sends the link to finish joining', function (): void {
        Notification::fake();

        $this->postJson(route('api.v1.register'), ['name' => ' Sam Taylor ', 'email' => 'Sam@Example.com', 'password' => 'long enough'])
            ->assertCreated()
            ->assertJsonPath('data.name', 'Sam Taylor')
            ->assertJsonPath('data.email', 'sam@example.com')
            ->assertJsonPath('data.is_admin', false)
            ->assertJsonPath('data.email_confirmed', false)
            ->assertJsonPath('data.locked', true)
            ->assertJsonPath('data.parts', []);

        $user = User::query()->sole();
        expect($user->person->name)->toBe('Sam Taylor')
            ->and($user->email_verified_at)->toBeNull();
        $this->assertAuthenticatedAs($user);
        Notification::assertSentTo($user, ConfirmEmail::class, fn (ConfirmEmail $email): bool => $email->toMail($user)->subject === 'Finish joining Backstage');
    });

    it('allows one account per email address, ignoring case', function (): void {
        User::factory()->create(['email' => 'Jo@Example.com']);

        $this->postJson(route('api.v1.register'), ['name' => 'Jo', 'email' => 'jo@example.com', 'password' => 'long enough'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['email' => "There's already an account for jo@example.com."]);
        $this->assertGuest();
    });

    it('says what to fix in plain words', function (): void {
        $this->postJson(route('api.v1.register'), ['name' => '', 'email' => 'not an email', 'password' => 'short'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors([
                'name' => 'Put the name people at the jam know you by.',
                'email' => "That doesn't look like an email address.",
                'password' => 'Use at least 8 characters.',
            ]);
    });

    it('needs a password when joining without an invite', function (): void {
        $this->postJson(route('api.v1.register'), ['name' => 'Sam', 'email' => 'sam@example.com'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['password' => 'Choose a password.']);
    });

    it('limits how many accounts one address can make', function (): void {
        Notification::fake();

        foreach (range(1, 10) as $index) {
            $this->postJson(route('api.v1.register'), ['name' => "Person {$index}", 'email' => "p{$index}@example.com", 'password' => 'long enough'])->assertCreated();
            auth()->guard('web')->logout();
        }

        $this->postJson(route('api.v1.register'), ['name' => 'One more', 'email' => 'more@example.com', 'password' => 'long enough'])->assertTooManyRequests();
    });
});

describe('what you play', function (): void {
    it('replaces the parts you play', function (): void {
        $user = User::factory()->create();
        $bass = Part::query()->where('key', 'bass')->sole();
        $vocals = Part::query()->where('key', 'vocals')->sole();
        $user->person->parts()->attach(Part::query()->where('key', 'drums')->sole());

        $this->actingAs($user)->putJson(route('api.v1.me.parts.update'), ['part_ids' => [$bass->id, $vocals->id]])
            ->assertOk()
            ->assertJsonPath('data.parts.*.name', ['Vocals', 'Bass']);

        $this->actingAs($user)->putJson(route('api.v1.me.parts.update'), ['part_ids' => []])->assertOk()->assertJsonPath('data.parts', []);
    });

    it('needs you logged in', function (): void {
        $this->putJson(route('api.v1.me.parts.update'), ['part_ids' => []])->assertUnauthorized();
    });
});
