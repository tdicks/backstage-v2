<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Which v2 record each imported v1 row became, so the v1 import can be re-run safely.
     */
    public function up(): void
    {
        Schema::create('legacy_imports', function (Blueprint $table) {
            $table->id();
            $table->string('legacy_table', 64);
            $table->unsignedBigInteger('legacy_id');
            $table->string('model_type', 64);
            $table->unsignedBigInteger('model_id');
            $table->timestamps();

            $table->unique(['legacy_table', 'legacy_id']);
            $table->index(['model_type', 'model_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('legacy_imports');
    }
};
