<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * How long someone takes to set up on a part, and to clear off it, between songs (agreed
     * 2026-12-24): drums 3 min and 1, guitars and bass 2 and 1, keys 1 and 30s, vocals and the
     * rest 1 and nothing. Admins change them in the back office.
     */
    public function up(): void
    {
        Schema::table('parts', function (Blueprint $table): void {
            $table->unsignedSmallInteger('setup_seconds')->default(60)->after('position');
            $table->unsignedSmallInteger('clear_seconds')->default(0)->after('setup_seconds');
        });

        foreach (['drums' => [180, 60], 'lead_guitar' => [120, 60], 'rhythm_guitar' => [120, 60], 'bass' => [120, 60], 'keys' => [60, 30]] as $key => [$setup, $clear]) {
            DB::table('parts')->where('key', $key)->update(['setup_seconds' => $setup, 'clear_seconds' => $clear]);
        }
    }

    public function down(): void
    {
        Schema::table('parts', function (Blueprint $table): void {
            $table->dropColumn(['setup_seconds', 'clear_seconds']);
        });
    }
};
