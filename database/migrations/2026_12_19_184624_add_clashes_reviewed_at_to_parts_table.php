<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * When an admin last saved a part's clashes, so a part that rightly clashes with nothing isn't
     * listed under "No clashes set" for ever.
     */
    public function up(): void
    {
        Schema::table('parts', function (Blueprint $table): void {
            $table->timestamp('clashes_reviewed_at')->nullable()->after('merged_into_part_id');
        });
    }

    public function down(): void
    {
        Schema::table('parts', function (Blueprint $table): void {
            $table->dropColumn('clashes_reviewed_at');
        });
    }
};
