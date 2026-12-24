<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * The jam a planned set was last taken off (agreed 2026-12-24), so that jam's host can put it
     * back with Undo without being able to put anyone's planned set on their jam.
     */
    public function up(): void
    {
        Schema::table('sets', function (Blueprint $table): void {
            $table->foreignId('unscheduled_from_jam_id')->nullable()->after('jam_id')->constrained('jams')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('sets', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('unscheduled_from_jam_id');
        });
    }
};
