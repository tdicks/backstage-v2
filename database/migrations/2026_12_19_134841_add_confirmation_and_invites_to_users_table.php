<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Who invited an account, a new email waiting to be confirmed, and whether a member may invite.
     * Everyone who joined before confirmation existed counts as confirmed.
     */
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->string('pending_email')->nullable()->after('email');
            $table->foreignId('invited_by_user_id')->nullable()->after('is_admin')->constrained('users')->nullOnDelete();
            $table->boolean('can_invite')->default(true)->after('invited_by_user_id');
        });

        DB::table('users')->whereNull('email_verified_at')->update(['email_verified_at' => DB::raw('created_at')]);
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('invited_by_user_id');
            $table->dropColumn(['pending_email', 'can_invite']);
        });
    }
};
