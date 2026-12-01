<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

/**
 * The customer's page of an order (`/{locale}/o/{token}`): a random key per order, since numbers run in a row and
 * anyone could read the next one. Old orders get theirs here. "Order placed" gains the link ({link}) in every
 * channel, unless the shop already put it in.
 */
return new class extends Migration
{
    private const LINK = [
        'sms' => ['az' => ' İzləmək: {link}', 'ru' => ' Статус: {link}'],
        'whatsapp' => ['az' => "\n\n🔗 Sifarişin vəziyyəti: {link}", 'ru' => "\n\n🔗 Статус заказа: {link}"],
        'mail' => ['az' => "\n\nSifarişin vəziyyəti: {link}", 'ru' => "\n\nСтатус заказа: {link}"],
    ];

    public function up(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->string('public_token', 16)->nullable()->unique()->after('number');
        });
        DB::table('orders')->whereNull('public_token')->orderBy('id')->select('id')
            ->each(fn ($order) => DB::table('orders')->where('id', $order->id)->update(['public_token' => Str::random(10)]));

        DB::table('message_templates')->where('event', 'order_placed')->where('body', 'not like', '%{link}%')->get()
            ->each(function (object $template) {
                $link = self::LINK[$template->channel][$template->locale] ?? null;
                if ($link === null) {
                    return;
                }
                // A letter keeps its signature last.
                $signature = "\n\n{shop_name}";
                $body = $template->channel === 'mail' && str_ends_with($template->body, $signature)
                    ? mb_substr($template->body, 0, -mb_strlen($signature)).$link.$signature
                    : $template->body.$link;
                DB::table('message_templates')->where('id', $template->id)->update(['body' => $body, 'updated_at' => now()]);
            });
    }

    public function down(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->dropColumn('public_token');
        });
    }
};
