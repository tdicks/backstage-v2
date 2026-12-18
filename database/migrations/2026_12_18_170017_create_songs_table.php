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
        Schema::create('songs', function (Blueprint $table) {
            $table->id();
            $table->string('title');
            $table->string('artist');
            $table->string('normalised_title');
            $table->string('normalised_artist');
            $table->boolean('is_standard')->default(false);
            $table->unsignedInteger('duration_seconds')->nullable();
            $table->string('source')->nullable();
            $table->string('source_id')->nullable();
            $table->foreignId('added_by_person_id')->nullable()->constrained('people')->nullOnDelete();
            $table->timestamps();

            $table->index(['normalised_artist', 'normalised_title']);
            $table->index(['is_standard', 'artist', 'title']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('songs');
    }
};
