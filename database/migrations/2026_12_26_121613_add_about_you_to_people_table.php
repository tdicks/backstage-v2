<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * About you (agreed 2026-12-26): a short bio, a photo in the storage bucket, and whether you show
     * in People.
     */
    public function up(): void
    {
        Schema::table('people', function (Blueprint $table) {
            $table->text('bio')->nullable()->after('name');
            $table->string('photo_path')->nullable()->after('bio');
            $table->boolean('show_in_people')->default(true)->after('photo_path');
        });
    }

    public function down(): void
    {
        Schema::table('people', function (Blueprint $table) {
            $table->dropColumn(['bio', 'photo_path', 'show_in_people']);
        });
    }
};
