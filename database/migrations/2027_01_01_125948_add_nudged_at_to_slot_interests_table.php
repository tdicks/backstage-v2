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
        Schema::table('slot_interests', function (Blueprint $table) {
            $table->timestamp('nudged_at')->nullable()->after('person_id');
            $table->timestamp('nudged_again_at')->nullable()->after('nudged_at');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('slot_interests', function (Blueprint $table) {
            $table->dropColumn(['nudged_at', 'nudged_again_at']);
        });
    }
};
