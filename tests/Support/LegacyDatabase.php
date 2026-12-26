<?php

namespace Tests\Support;

use Illuminate\Database\Connection;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * A v1-shaped database on the `legacy` connection for importer tests. Rows go in with plain
 * inserts, never v2 factories, so tests see v1 data as it really is.
 */
class LegacyDatabase
{
    public static function create(): void
    {
        $schema = Schema::connection('legacy');

        $schema->create('users', function (Blueprint $table): void {
            $table->id();
            $table->string('name');
            $table->string('email');
            $table->timestamp('email_verified_at')->nullable();
            $table->string('password')->nullable();
            $table->string('remember_token')->nullable();
            $table->boolean('is_admin')->default(false);
            $table->text('slot_coverage')->nullable();
            $table->text('bio')->nullable();
            $table->boolean('hide_from_directory')->default(false);
            $table->boolean('is_deleted_account')->default(false);
            $table->timestamp('deleted_account_at')->nullable();
            $table->timestamps();
        });

        $schema->create('social_accounts', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('user_id');
            $table->string('provider');
            $table->string('provider_id');
            $table->timestamps();
        });

        $schema->create('slot_types', function (Blueprint $table): void {
            $table->id();
            $table->string('key');
            $table->string('name');
            $table->integer('sort_order')->default(0);
            $table->boolean('active')->default(true);
            $table->timestamps();
        });

        $schema->create('slot_type_conflicts', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('slot_type_id');
            $table->unsignedBigInteger('conflicting_slot_type_id');
            $table->timestamps();
        });

        $schema->create('jam_standard_songs', function (Blueprint $table): void {
            $table->id();
            $table->string('artist');
            $table->string('title');
            $table->text('notes')->nullable();
            $table->boolean('is_active')->default(true);
            $table->unsignedBigInteger('created_by_user_id')->nullable();
            $table->integer('duration')->nullable();
            $table->string('source')->nullable();
            $table->timestamps();
        });

        $schema->create('jam_standard_slots', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('jam_standard_song_id');
            $table->string('name');
            $table->integer('position')->default(0);
            $table->timestamps();
        });

        $schema->create('jam_standard_user_slots', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('jam_standard_song_id');
            $table->unsignedBigInteger('user_id');
            $table->string('slot_name');
            $table->timestamps();
        });

        $schema->create('jam_sessions', function (Blueprint $table): void {
            $table->id();
            $table->string('name');
            $table->date('date');
            $table->text('description')->nullable();
            $table->boolean('is_closed')->default(false);
            $table->boolean('is_archived')->default(false);
            $table->boolean('is_live')->default(false);
            $table->unsignedBigInteger('jam_manager_id')->nullable();
            $table->timestamp('deleted_at')->nullable();
            $table->timestamps();
        });

        $schema->create('sets', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('owner_id');
            $table->unsignedBigInteger('jam_session_id')->nullable();
            $table->string('name');
            $table->text('description')->nullable();
            $table->boolean('performed')->default(false);
            $table->boolean('signups_open')->default(true);
            $table->integer('position')->default(0);
            $table->boolean('song_requests')->default(true);
            $table->text('collaborator_ids')->nullable();
            $table->boolean('free_for_all')->default(false);
            $table->timestamp('deleted_at')->nullable();
            $table->timestamps();
        });

        $schema->create('songs', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('set_id');
            $table->string('artist');
            $table->string('title');
            $table->text('notes')->nullable();
            $table->integer('position')->default(0);
            $table->integer('duration')->nullable();
            $table->string('source')->nullable();
            $table->unsignedBigInteger('jam_standard_song_id')->nullable();
            $table->timestamps();
        });

        $schema->create('slots', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('song_id');
            $table->string('name');
            $table->unsignedBigInteger('user_id')->nullable();
            $table->string('manual_performer_name')->nullable();
            $table->integer('position')->default(0);
            $table->timestamps();
        });

        $schema->create('jam_session_attendances', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('jam_session_id');
            $table->unsignedBigInteger('user_id');
            $table->string('status')->default('maybe');
            $table->timestamps();
        });

        $schema->create('jam_session_sign_ins', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('jam_session_id');
            $table->unsignedBigInteger('user_id');
            $table->timestamp('signed_in_at');
            $table->timestamps();
        });
    }

    /**
     * Inserts a v1 row and returns its id. Lifts the importer's read-only switch first.
     *
     * @param  array<string, mixed>  $row
     */
    /**
     * The bytes of a v1 database file (on its own connection, so the test `legacy` connection is
     * untouched) with one member and a set holding Superstition and a near match, Superstiton.
     */
    public static function sampleFile(): string
    {
        $path = (string) tempnam(sys_get_temp_dir(), 'v1-test-');
        $original = config('database.connections.legacy');
        config(['database.connections.legacy' => ['driver' => 'sqlite', 'database' => $path, 'prefix' => '', 'foreign_key_constraints' => false]]);
        DB::purge('legacy');

        try {
            self::create();
            $owner = self::user(['name' => 'Priya Shah', 'email' => 'priya@example.com']);
            $set = self::set($owner, self::jam());
            self::song($set, 'Superstition', 'Stevie Wonder');
            self::song($set, 'Superstiton', 'Stevie Wonder');
        } finally {
            DB::purge('legacy');
            config(['database.connections.legacy' => $original]);
        }

        $bytes = (string) file_get_contents($path);
        unlink($path);

        return $bytes;
    }

    public static function insert(string $table, array $row): int
    {
        $connection = self::connection();
        $connection->statement('PRAGMA query_only = OFF');

        return (int) $connection->table($table)->insertGetId([
            'created_at' => '2025-06-01 19:00:00',
            'updated_at' => '2025-06-01 19:00:00',
            ...$row,
        ]);
    }

    /** @param  array<string, mixed>  $row */
    public static function user(array $row = []): int
    {
        static $count = 0;
        $count++;

        return self::insert('users', [
            'name' => "Player {$count}",
            'email' => "player{$count}@example.com",
            'password' => '$2y$04$v1v1v1v1v1v1v1v1v1v1v.Hk2sT1y0b8xQq2m3n4o5p6q7r8s9t0u',
            'email_verified_at' => '2025-01-01 10:00:00',
            ...$row,
        ]);
    }

    /** @param  array<string, mixed>  $row */
    public static function jam(array $row = []): int
    {
        return self::insert('jam_sessions', ['name' => 'Thursday jam', 'date' => '2025-06-05', ...$row]);
    }

    /** @param  array<string, mixed>  $row */
    public static function set(int $ownerId, ?int $jamId, array $row = []): int
    {
        return self::insert('sets', ['owner_id' => $ownerId, 'jam_session_id' => $jamId, 'name' => 'Early doors', ...$row]);
    }

    /** @param  array<string, mixed>  $row */
    public static function song(int $setId, string $title, string $artist, array $row = []): int
    {
        return self::insert('songs', ['set_id' => $setId, 'title' => $title, 'artist' => $artist, ...$row]);
    }

    /** @param  array<string, mixed>  $row */
    public static function slot(int $songId, string $part, array $row = []): int
    {
        return self::insert('slots', ['song_id' => $songId, 'name' => $part, ...$row]);
    }

    private static function connection(): Connection
    {
        return DB::connection('legacy');
    }
}
