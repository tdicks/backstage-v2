<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Running the night from the sheet: a running order that's separate from where sets sit on the
 * sheet, and sets or songs skipped tonight. The song on now is worked out from these.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('sets', function (Blueprint $table) {
            $table->unsignedInteger('running_order')->nullable()->after('position');
            $table->timestamp('skipped_at')->nullable()->after('played_at');
        });

        Schema::table('set_songs', function (Blueprint $table) {
            $table->timestamp('skipped_at')->nullable()->after('played_at');
        });
    }

    public function down(): void
    {
        Schema::table('set_songs', function (Blueprint $table) {
            $table->dropColumn('skipped_at');
        });

        Schema::table('sets', function (Blueprint $table) {
            $table->dropColumn(['running_order', 'skipped_at']);
        });
    }
};
