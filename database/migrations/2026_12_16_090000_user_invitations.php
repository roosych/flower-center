<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * A new staff member is invited by email and sets their own password: until then they have none.
 * The invitation link's token is kept encrypted (not hashed) so the panel can show the same link to copy.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('password')->nullable()->change();
            $table->text('invite_token')->nullable()->after('password');
            $table->timestamp('invited_at')->nullable()->after('invite_token');
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn(['invite_token', 'invited_at']);
        });
    }
};
