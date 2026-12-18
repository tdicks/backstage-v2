<?php

use App\Models\Jam;
use App\Models\Person;
use App\Models\Set;
use App\Models\Song;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;

it('seeds a known admin and a test user', function (): void {
    $this->seed(DatabaseSeeder::class);

    expect(User::query()->where('email', 'admin@example.com')->sole()->is_admin)->toBeTrue()
        ->and(User::query()->where('email', 'test@example.com')->sole()->is_admin)->toBeFalse();
});

it('seeds an example jam around the test user', function (): void {
    $this->seed(DatabaseSeeder::class);

    $you = User::query()->where('email', 'test@example.com')->sole()->person;
    $jam = Jam::query()->where('name', 'Friday jam')->sole();

    expect($jam->host->user->email)->toBe('admin@example.com')
        ->and($jam->sets()->orderBy('position')->pluck('name')->all())->toBe(['Early doors', 'Heavy hour', 'Closing set'])
        ->and($jam->sets()->where('name', 'Heavy hour')->sole()->owner->is($you))->toBeTrue()
        ->and(Set::query()->whereNull('jam_id')->sole()->owner->is($you))->toBeTrue()
        ->and($you->slots()->count())->toBe(2)
        ->and($you->capabilities()->count())->toBe(2)
        ->and($you->parts()->pluck('key')->sort()->values()->all())->toBe(['bass', 'rhythm_guitar'])
        ->and(Person::query()->where('name', 'Big Steve')->sole()->isGuest())->toBeTrue()
        ->and($jam->attendances()->count())->toBe(8);
});

it('normalises the seeded songs', function (): void {
    $this->seed(DatabaseSeeder::class);

    expect(Song::query()->where('title', 'Mr Brightside')->sole())
        ->normalised_title->toBe('mr brightside')
        ->normalised_artist->toBe('killers');
});

it('refuses to seed production', function (): void {
    app()->detectEnvironment(fn (): string => 'production');

    app(DatabaseSeeder::class)->run();
})->throws(RuntimeException::class, 'Refusing to seed production');
