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
        Schema::table('songs', function (Blueprint $table) {
            $table->unsignedSmallInteger('year')->nullable()->after('duration_seconds');
            $table->timestamp('details_checked_at')->nullable()->after('year');
            $table->boolean('details_set_by_admin')->default(false)->after('details_checked_at');
            $table->index('details_checked_at');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('songs', function (Blueprint $table) {
            $table->dropIndex(['details_checked_at']);
            $table->dropColumn(['year', 'details_checked_at', 'details_set_by_admin']);
        });
    }
};
