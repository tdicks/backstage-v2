<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;
use RuntimeException;

class DatabaseSeeder extends Seeder
{
    /**
     * Seed a local or test database with known accounts and an example jam. Model events stay on:
     * songs normalise themselves and shared records count versions as they save. Never runs in production:
     * create real admins there with `php artisan app:create-admin`.
     */
    public function run(): void
    {
        if (app()->isProduction()) {
            throw new RuntimeException('Refusing to seed production. Use `php artisan app:create-admin` to add an admin.');
        }

        User::factory()->admin()->create([
            'name' => 'Admin',
            'email' => 'admin@example.com',
        ]);

        User::factory()->create([
            'name' => 'Test User',
            'email' => 'test@example.com',
        ]);

        $this->call(ExampleJamSeeder::class);
    }
}
