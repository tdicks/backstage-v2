<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Someone running a set asking a member to play a part. A part can be asked of several people
     * at once; the first "I'm in" gets it and the other asks are withdrawn (soft deleted, so a
     * withdrawn ask can be put back with Undo).
     */
    public function up(): void
    {
        Schema::create('slot_asks', function (Blueprint $table) {
            $table->id();
            $table->foreignId('slot_id')->constrained()->cascadeOnDelete();
            $table->foreignId('person_id')->constrained('people');
            $table->foreignId('asked_by_person_id')->nullable()->constrained('people')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();
            $table->index(['slot_id', 'deleted_at']);
            $table->index(['person_id', 'deleted_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('slot_asks');
    }
};
