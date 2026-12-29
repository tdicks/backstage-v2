<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Standard suggestions are gone (user decision 2026-12-29): organisers choose standards from how
     * often songs are played.
     */
    public function up(): void
    {
        Schema::dropIfExists('standard_suggestions');
    }

    public function down(): void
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
};
