<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * A person can play several parts on one song (sing and play guitar); part conflicts decide
     * which combinations aren't allowed. They still can't take the same part twice.
     */
    public function up(): void
    {
        Schema::table('slots', function (Blueprint $table) {
            $table->unique(['set_song_id', 'person_id', 'part_id']);
        });

        Schema::table('slots', function (Blueprint $table) {
            $table->dropUnique(['set_song_id', 'person_id']);
        });
    }

    public function down(): void
    {
        Schema::table('slots', function (Blueprint $table) {
            $table->unique(['set_song_id', 'person_id']);
        });

        Schema::table('slots', function (Blueprint $table) {
            $table->dropUnique(['set_song_id', 'person_id', 'part_id']);
        });
    }
};
