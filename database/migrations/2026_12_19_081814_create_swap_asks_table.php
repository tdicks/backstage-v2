<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * A member asking for a part someone else's name is down for ("Ask Jo for bass"). Only the
     * holder answers. An ask is for the holder at the time: once the part changes hands any other
     * way it no longer counts. Answered and withdrawn asks are soft deleted so they can be undone;
     * `accepted_at` marks the one that got the part, so the holder can take it back with Undo.
     */
    public function up(): void
    {
        Schema::create('swap_asks', function (Blueprint $table) {
            $table->id();
            $table->foreignId('slot_id')->constrained()->cascadeOnDelete();
            $table->foreignId('person_id')->constrained('people');
            $table->foreignId('holder_person_id')->constrained('people');
            $table->timestamp('accepted_at')->nullable();
            $table->timestamps();
            $table->softDeletes();
            $table->index(['slot_id', 'deleted_at']);
            $table->index(['holder_person_id', 'deleted_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('swap_asks');
    }
};
