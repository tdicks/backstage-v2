<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Songbook review decisions for v1 songs that nearly match a songbook song, reused on every
     * later import run. Keyed by the v1 song's normalised title and artist, so a decision covers
     * every per-set copy of that song.
     */
    public function up(): void
    {
        Schema::create('legacy_song_decisions', function (Blueprint $table) {
            $table->id();
            $table->string('normalised_title');
            $table->string('normalised_artist');
            $table->string('decision', 16);
            $table->string('title')->nullable();
            $table->string('artist')->nullable();
            $table->timestamps();

            $table->unique(['normalised_title', 'normalised_artist']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('legacy_song_decisions');
    }
};
