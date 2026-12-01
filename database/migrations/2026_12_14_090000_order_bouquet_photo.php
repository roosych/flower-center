<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The photo of the made bouquet (media collection `bouquet` of the order) comes from the florist in the staff's
 * Telegram group, as a reply to the bot's post about the order: the post's id tells which order it is.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->unsignedBigInteger('telegram_message_id')->nullable()->index()->after('public_token');
        });
    }

    public function down(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->dropColumn('telegram_message_id');
        });
    }
};
