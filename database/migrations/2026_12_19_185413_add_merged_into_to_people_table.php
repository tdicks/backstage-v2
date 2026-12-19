<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * A written-in guest matched to a member, or merged with another guest of the same name, keeps
     * its row (people are never deleted) and remembers who it became.
     */
    public function up(): void
    {
        Schema::table('people', function (Blueprint $table): void {
            $table->foreignId('merged_into_person_id')->nullable()->after('anonymised_at')->constrained('people')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('people', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('merged_into_person_id');
        });
    }
};
