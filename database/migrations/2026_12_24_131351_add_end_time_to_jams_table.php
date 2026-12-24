<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * When the jam ends, in the jam's timezone (agreed 2026-12-24). Earlier than the start means
     * the next morning. Empty means not said.
     */
    public function up(): void
    {
        Schema::table('jams', function (Blueprint $table): void {
            $table->time('end_time')->nullable()->after('start_time');
        });
    }

    public function down(): void
    {
        Schema::table('jams', function (Blueprint $table): void {
            $table->dropColumn('end_time');
        });
    }
};
