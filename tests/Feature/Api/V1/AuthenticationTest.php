<?php

use App\Models\User;

it('logs in with a valid email and password', function (): void {
    $user = User::factory()->create(['password' => 'secret-password']);

    $this->postJson(route('api.v1.login'), [
        'email' => $user->email,
        'password' => 'secret-password',
    ])
        ->assertOk()
        ->assertExactJson(['data' => [
            'id' => $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'pending_email' => null,
            'email_confirmed' => true,
            'confirm_by' => null,
            'locked' => false,
            'invited' => false,
            'has_password' => true,
            'can_invite' => true,
            'is_admin' => false,
            'is_guest' => false,
            'person_id' => $user->person->id,
            'bio' => null,
            'photo_url' => null,
            'show_in_people' => true,
            'parts' => [],
            'tips' => null,
            'tips_seen' => [],
            'suggestions' => true,
        ]]);

    $this->assertAuthenticatedAs($user, 'web');
});

it('refuses a wrong password in plain words', function (): void {
    $user = User::factory()->create(['password' => 'secret-password']);

    $this->postJson(route('api.v1.login'), [
        'email' => $user->email,
        'password' => 'not-it',
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['email' => "That email and password don't match."]);

    $this->assertGuest('web');
});

it('requires an email and password', function (): void {
    $this->postJson(route('api.v1.login'), [])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['email', 'password']);
});

it('limits repeated login attempts', function (): void {
    $user = User::factory()->create();

    foreach (range(1, 10) as $attempt) {
        $this->postJson(route('api.v1.login'), ['email' => $user->email, 'password' => 'wrong']);
    }

    $this->postJson(route('api.v1.login'), ['email' => $user->email, 'password' => 'wrong'])
        ->assertTooManyRequests();
});

it('returns the person using the app', function (): void {
    $user = User::factory()->create();

    $this->actingAs($user)
        ->getJson(route('api.v1.me'))
        ->assertOk()
        ->assertJsonPath('data.id', $user->id)
        ->assertJsonPath('data.is_admin', false)
        ->assertJsonPath('data.is_guest', false);
});

it('tells the app when the person is an admin', function (): void {
    $this->actingAs(User::factory()->admin()->create())
        ->getJson(route('api.v1.me'))
        ->assertOk()
        ->assertJsonPath('data.is_admin', true);
});

it('refuses me when not logged in', function (): void {
    $this->getJson(route('api.v1.me'))->assertUnauthorized();
});

it('logs out', function (): void {
    $user = User::factory()->create();

    $this->actingAs($user)
        ->postJson(route('api.v1.logout'))
        ->assertNoContent();

    $this->assertGuest('web');
});
