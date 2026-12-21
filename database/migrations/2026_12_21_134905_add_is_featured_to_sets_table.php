<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Feature sets (agreed 2026-12-21): the jam's host or an admin features a set, which shows first in
 * the jam's list of sets with a gold edge. The running order doesn't change.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('sets', function (Blueprint $table) {
            $table->boolean('is_featured')->default(false)->after('position');
        });
    }

    public function down(): void
    {
        Schema::table('sets', function (Blueprint $table) {
            $table->dropColumn('is_featured');
        });
    }
};
