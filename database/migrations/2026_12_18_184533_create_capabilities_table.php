<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * "I can play this": a person can play a part on a songbook song.
     */
    public function up(): void
    {
        Schema::create('capabilities', function (Blueprint $table) {
            $table->id();
            $table->foreignId('person_id')->constrained('people')->cascadeOnDelete();
            $table->foreignId('song_id')->constrained()->cascadeOnDelete();
            $table->foreignId('part_id')->constrained()->cascadeOnDelete();
            $table->timestamps();

            $table->unique(['person_id', 'song_id', 'part_id']);
            $table->index(['song_id', 'part_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('capabilities');
    }
};
