<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * When the set on stage went on (agreed 2026-12-25): the song on now follows the ticks made
     * since then, so putting a set back on later starts again from its first song left.
     */
    public function up(): void
    {
        Schema::table('jams', function (Blueprint $table): void {
            $table->timestamp('on_stage_at')->nullable()->after('on_stage_set_id');
        });
    }

    public function down(): void
    {
        Schema::table('jams', function (Blueprint $table): void {
            $table->dropColumn('on_stage_at');
        });
    }
};
