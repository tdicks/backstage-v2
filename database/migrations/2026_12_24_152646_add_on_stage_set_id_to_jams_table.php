<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * The set on stage while the jam is on (agreed 2026-12-24). Null, or a set with nothing left to
     * play, means nothing's on: the night starts empty, and a set ending clears the stage until the
     * host starts the next one.
     */
    public function up(): void
    {
        Schema::table('jams', function (Blueprint $table): void {
            $table->foreignId('on_stage_set_id')->nullable()->after('status')->constrained('sets')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('jams', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('on_stage_set_id');
        });
    }
};
