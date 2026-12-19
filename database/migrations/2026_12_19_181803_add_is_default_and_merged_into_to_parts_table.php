<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Default parts for a new song are set in the back office (they were fixed in code), and a part
     * merged into another remembers which, so writing in its old name finds the one that's left.
     */
    public function up(): void
    {
        Schema::table('parts', function (Blueprint $table): void {
            $table->boolean('is_default')->default(false)->after('is_standard');
            $table->foreignId('merged_into_part_id')->nullable()->after('is_active')->constrained('parts')->nullOnDelete();
        });

        DB::table('parts')->whereIn('key', ['vocals', 'lead_guitar', 'bass', 'drums'])->update(['is_default' => true]);
    }

    public function down(): void
    {
        Schema::table('parts', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('merged_into_part_id');
            $table->dropColumn('is_default');
        });
    }
};
