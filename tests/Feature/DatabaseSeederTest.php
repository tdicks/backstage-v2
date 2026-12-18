<?php

use App\Models\User;
use Database\Seeders\DatabaseSeeder;

it('seeds a known admin and a test user', function (): void {
    $this->seed(DatabaseSeeder::class);

    expect(User::query()->where('email', 'admin@example.com')->sole()->is_admin)->toBeTrue()
        ->and(User::query()->where('email', 'test@example.com')->sole()->is_admin)->toBeFalse();
});

it('refuses to seed production', function (): void {
    app()->detectEnvironment(fn (): string => 'production');

    app(DatabaseSeeder::class)->run();
})->throws(RuntimeException::class, 'Refusing to seed production');
