<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('parts', function (Blueprint $table) {
            $table->id();
            $table->string('key')->unique();
            $table->string('name');
            $table->unsignedInteger('position')->default(0);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        $now = now();
        $defaults = [
            'vocals' => 'Vocals',
            'lead_guitar' => 'Lead guitar',
            'rhythm_guitar' => 'Rhythm guitar',
            'bass' => 'Bass',
            'drums' => 'Drums',
            'keys' => 'Keys',
        ];

        DB::table('parts')->insert(array_map(
            fn (string $key, string $name, int $position): array => [
                'key' => $key,
                'name' => $name,
                'position' => $position,
                'is_active' => true,
                'created_at' => $now,
                'updated_at' => $now,
            ],
            array_keys($defaults),
            array_values($defaults),
            range(1, count($defaults)),
        ));
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('parts');
    }
};
