<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Roughly when the host means a set to go on, in the jam's timezone (agreed 2026-12-24: any
     * set, host or admin only). Only an aim: the running order decides, and shows how far off it is.
     */
    public function up(): void
    {
        Schema::table('sets', function (Blueprint $table): void {
            $table->time('aimed_at')->nullable()->after('running_order');
        });
    }

    public function down(): void
    {
        Schema::table('sets', function (Blueprint $table): void {
            $table->dropColumn('aimed_at');
        });
    }
};
