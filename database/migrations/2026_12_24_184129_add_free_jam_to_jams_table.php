<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * A free jam on stage (agreed 2026-12-24): something on that isn't a set, from when it started,
     * with an optional name ("Birthday song for Jo"). Null when it isn't on. Never saved as a set.
     */
    public function up(): void
    {
        Schema::table('jams', function (Blueprint $table): void {
            $table->timestamp('free_jam_started_at')->nullable()->after('on_stage_set_id');
            $table->string('free_jam_name', 60)->nullable()->after('free_jam_started_at');
        });
    }

    public function down(): void
    {
        Schema::table('jams', function (Blueprint $table): void {
            $table->dropColumn(['free_jam_started_at', 'free_jam_name']);
        });
    }
};
