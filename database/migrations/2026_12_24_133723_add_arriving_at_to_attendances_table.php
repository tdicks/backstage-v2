<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Roughly when someone going expects to arrive, in the jam's timezone (agreed 2026-12-24).
     * Empty means the start, or not said.
     */
    public function up(): void
    {
        Schema::table('attendances', function (Blueprint $table): void {
            $table->time('arriving_at')->nullable()->after('status');
        });
    }

    public function down(): void
    {
        Schema::table('attendances', function (Blueprint $table): void {
            $table->dropColumn('arriving_at');
        });
    }
};
