<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * A customer's language (what messages to them are written in; empty: Azerbaijani) and a warning staff see when they
 * take that customer's order ("звонить только после 18:00", "дважды не забрал заказ").
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('customers', function (Blueprint $table) {
            $table->string('locale', 2)->nullable()->after('email');
            $table->string('alert', 255)->nullable()->after('note');
        });
    }

    public function down(): void
    {
        Schema::table('customers', fn (Blueprint $table) => $table->dropColumn(['locale', 'alert']));
    }
};
