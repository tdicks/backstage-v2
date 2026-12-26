<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * A venue can belong to one display, so new jams there pick it; each jam keeps the display it
     * shows on, which an admin can change. Deleting a display leaves them without one.
     */
    public function up(): void
    {
        Schema::table('venues', function (Blueprint $table) {
            $table->foreignId('display_id')->nullable()->after('address')->constrained()->nullOnDelete();
        });

        Schema::table('jams', function (Blueprint $table) {
            $table->foreignId('display_id')->nullable()->after('venue_id')->constrained()->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('jams', function (Blueprint $table) {
            $table->dropConstrainedForeignId('display_id');
        });

        Schema::table('venues', function (Blueprint $table) {
            $table->dropConstrainedForeignId('display_id');
        });
    }
};
