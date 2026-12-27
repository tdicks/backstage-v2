<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Who wrote a guest in that night (agreed 2026-12-27), for the host and admins to see on the
     * guest's card. Null when nobody did, such as someone who checked themselves in.
     */
    public function up(): void
    {
        Schema::table('attendances', function (Blueprint $table) {
            $table->foreignId('written_in_by_person_id')->nullable()->after('checked_in_at')->constrained('people')->nullOnDelete();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('attendances', function (Blueprint $table) {
            $table->dropConstrainedForeignId('written_in_by_person_id');
        });
    }
};
