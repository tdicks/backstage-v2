<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Standard parts are the common set used by song templates and highlighting; set owners can
     * also write in their own, which join the shared list.
     */
    public function up(): void
    {
        Schema::table('parts', function (Blueprint $table) {
            $table->boolean('is_standard')->default(false)->after('position');
            $table->foreignId('added_by_person_id')->nullable()->after('is_active')->constrained('people')->nullOnDelete();
        });

        DB::table('parts')
            ->whereIn('key', ['vocals', 'lead_guitar', 'rhythm_guitar', 'bass', 'drums', 'keys'])
            ->update(['is_standard' => true]);
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('parts', function (Blueprint $table) {
            $table->dropConstrainedForeignId('added_by_person_id');
            $table->dropColumn('is_standard');
        });
    }
};
