<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Free jams become sets the host adds to the running order (user decision 2027-01-02): a set with
 * a length and no songs. When a set went on stage is kept, so a finished free jam knows how long it
 * ran. The jam's own untimed free jam goes.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('sets', function (Blueprint $table): void {
            $table->unsignedSmallInteger('free_jam_minutes')->nullable()->after('aimed_at');
            $table->timestamp('started_at')->nullable()->after('free_jam_minutes');
        });

        Schema::table('jams', function (Blueprint $table): void {
            $table->dropColumn(['free_jam_started_at', 'free_jam_name']);
        });
    }

    public function down(): void
    {
        Schema::table('jams', function (Blueprint $table): void {
            $table->timestamp('free_jam_started_at')->nullable();
            $table->string('free_jam_name', 60)->nullable();
        });

        Schema::table('sets', function (Blueprint $table): void {
            $table->dropColumn(['free_jam_minutes', 'started_at']);
        });
    }
};
