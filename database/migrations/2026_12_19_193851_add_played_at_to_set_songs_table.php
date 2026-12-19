<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * A song on a set can go unplayed even when its set or jam is over, so "played" is per song.
     * Songs on sets already marked played (v1's "performed") start out played at the same time.
     */
    public function up(): void
    {
        Schema::table('set_songs', function (Blueprint $table) {
            $table->timestamp('played_at')->nullable()->after('notes');
            $table->index(['song_id', 'played_at']);
        });

        DB::table('set_songs')
            ->whereIn('set_id', DB::table('sets')->whereNotNull('played_at')->select('id'))
            ->update(['played_at' => DB::raw('(select sets.played_at from sets where sets.id = set_songs.set_id)')]);
    }

    public function down(): void
    {
        Schema::table('set_songs', function (Blueprint $table) {
            $table->dropIndex(['song_id', 'played_at']);
            $table->dropColumn('played_at');
        });
    }
};
