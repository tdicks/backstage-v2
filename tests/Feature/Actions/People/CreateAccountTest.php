<?php

use App\Actions\People\CreateAccount;
use App\Models\Person;
use App\Models\Slot;
use Illuminate\Support\Facades\Hash;

it('creates an account and its person', function (): void {
    $user = app(CreateAccount::class)->handle(name: 'Priya Shah', email: 'priya@example.com', password: 'a-long-password');

    expect($user->person->name)->toBe('Priya Shah')
        ->and($user->is_admin)->toBeFalse()
        ->and($user->email_verified_at)->toBeNull()
        ->and(Hash::check('a-long-password', $user->password))->toBeTrue()
        ->and(Person::query()->count())->toBe(1);
});

it('can create a verified admin', function (): void {
    $user = app(CreateAccount::class)->handle(name: 'Admin', email: 'admin@example.com', password: 'a-long-password', isAdmin: true, emailVerified: true);

    expect($user->is_admin)->toBeTrue()
        ->and($user->email_verified_at)->not->toBeNull();
});

it('keeps a guest\'s person, and so their slots, when they sign up', function (): void {
    $guest = Person::factory()->guest()->create(['name' => 'Steve']);
    Slot::factory()->takenBy($guest)->create();
    $peopleBefore = Person::query()->count();

    $user = app(CreateAccount::class)->handle(name: 'Big Steve', email: 'steve@example.com', password: 'a-long-password', guest: $guest);

    expect($user->person->is($guest))->toBeTrue()
        ->and($guest->fresh()->isGuest())->toBeFalse()
        ->and($guest->fresh()->name)->toBe('Big Steve')
        ->and($guest->slots()->count())->toBe(1)
        ->and(Person::query()->count())->toBe($peopleBefore);
});
