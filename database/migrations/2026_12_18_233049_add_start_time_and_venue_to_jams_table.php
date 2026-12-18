<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('jams', function (Blueprint $table) {
            $table->time('start_time')->nullable()->after('starts_on');
            $table->foreignId('venue_id')->nullable()->after('description')->constrained()->nullOnDelete();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('jams', function (Blueprint $table) {
            $table->dropConstrainedForeignId('venue_id');
            $table->dropColumn('start_time');
        });
    }
};
