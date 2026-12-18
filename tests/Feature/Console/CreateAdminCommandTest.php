<?php

use App\Models\User;
use Illuminate\Database\Eloquent\MassAssignmentException;
use Illuminate\Support\Facades\Hash;

it('creates an admin with the password typed in', function (): void {
    $this->artisan('app:create-admin', ['--name' => 'Jo Host', '--email' => 'jo@example.com'])
        ->expectsQuestion('Password', 'a-long-enough-password')
        ->expectsOutputToContain('Created admin account for jo@example.com.')
        ->assertSuccessful();

    $admin = User::query()->where('email', 'jo@example.com')->sole();

    expect($admin->is_admin)->toBeTrue()
        ->and($admin->name)->toBe('Jo Host')
        ->and($admin->email_verified_at)->not->toBeNull()
        ->and(Hash::check('a-long-enough-password', $admin->password))->toBeTrue();
});

it('asks for the name and email when they are not given', function (): void {
    $this->artisan('app:create-admin')
        ->expectsQuestion('Email address', 'sam@example.com')
        ->expectsQuestion('Name', 'Sam')
        ->expectsQuestion('Password', 'another-long-password')
        ->assertSuccessful();

    expect(User::query()->where('email', 'sam@example.com')->sole()->is_admin)->toBeTrue();
});

it('generates and shows a password when it cannot ask', function (): void {
    $this->artisan('app:create-admin', ['--name' => 'Jo', '--email' => 'jo@example.com', '--no-interaction' => true])
        ->expectsOutputToContain('Generated password')
        ->assertSuccessful();

    $admin = User::query()->where('email', 'jo@example.com')->sole();

    expect($admin->is_admin)->toBeTrue()
        ->and($admin->password)->not->toBeEmpty();
});

it('makes an existing person an admin without changing their password', function (): void {
    $user = User::factory()->create(['email' => 'alex@example.com', 'password' => 'their-own-password']);

    $this->artisan('app:create-admin', ['--email' => 'alex@example.com'])
        ->expectsOutputToContain('alex@example.com is now an admin.')
        ->assertSuccessful();

    $user->refresh();
    expect($user->is_admin)->toBeTrue()
        ->and(Hash::check('their-own-password', $user->password))->toBeTrue();
});

it('leaves an existing admin alone', function (): void {
    User::factory()->admin()->create(['email' => 'alex@example.com']);

    $this->artisan('app:create-admin', ['--email' => 'alex@example.com'])
        ->expectsOutputToContain('already an admin')
        ->assertSuccessful();
});

it('refuses an invalid email address', function (): void {
    $this->artisan('app:create-admin', ['--email' => 'not-an-email'])
        ->expectsOutputToContain("isn't a valid email address")
        ->assertFailed();

    expect(User::query()->count())->toBe(0);
});

it('does not let is_admin be mass assigned', function (): void {
    new User(['name' => 'X', 'email' => 'x@example.com', 'password' => 'x', 'is_admin' => true]);
})->throws(MassAssignmentException::class);
