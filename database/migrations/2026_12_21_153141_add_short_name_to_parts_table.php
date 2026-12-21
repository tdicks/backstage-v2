<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Short names for the usual parts, filled in where a part's full name matches exactly
     * (ignoring capitals), unless another part already goes by that name. Anything else starts without one and shows its full name.
     *
     * @var array<string, string>
     */
    private const USUAL = [
        'lead guitar' => 'Lead Gtr',
        'rhythm guitar' => 'Rhy Gtr',
        'lead vocals' => 'Lead Vox',
        'backing vocals' => 'Back Vox',
        'saxophone' => 'Sax',
        'keyboards' => 'Keys',
        'bass guitar' => 'Bass',
        'acoustic guitar' => 'Acc Gtr',
        'percussion' => 'Perc',
        'harmonica' => 'Harp',
        'trumpet' => 'Tpt',
        'trombone' => 'Tbn',
    ];

    public function up(): void
    {
        Schema::table('parts', function (Blueprint $table) {
            $table->string('short_name', 20)->nullable()->after('name');
        });

        $parts = DB::table('parts')->get(['id', 'name']);
        $taken = $parts->map(fn (object $part): string => mb_strtolower(trim($part->name)))->all();

        foreach ($parts as $part) {
            $short = self::USUAL[mb_strtolower(trim($part->name))] ?? null;

            // "Keys" stays off Keyboards when there's already a part called Keys.
            if ($short === null || in_array(mb_strtolower($short), $taken, true)) {
                continue;
            }

            DB::table('parts')->where('id', $part->id)->update(['short_name' => $short]);
            $taken[] = mb_strtolower($short);
        }
    }

    public function down(): void
    {
        Schema::table('parts', function (Blueprint $table) {
            $table->dropColumn('short_name');
        });
    }
};
