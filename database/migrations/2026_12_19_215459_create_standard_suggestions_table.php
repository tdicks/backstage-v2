<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * "Suggest as a standard": one row per person suggesting a song, or Backstage's own suggestion
     * (no person) once a song has been played at enough jams. Admins answer every open suggestion
     * for a song at once: accepted (marked as a standard) or "Not now".
     */
    public function up(): void
    {
        Schema::create('standard_suggestions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('song_id')->constrained()->cascadeOnDelete();
            $table->foreignId('person_id')->nullable()->constrained('people')->cascadeOnDelete();
            $table->unsignedInteger('jam_count')->nullable();
            $table->string('outcome', 16)->nullable();
            $table->timestamp('answered_at')->nullable();
            $table->timestamps();

            $table->index(['song_id', 'answered_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('standard_suggestions');
    }
};
