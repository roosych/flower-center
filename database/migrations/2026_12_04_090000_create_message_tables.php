<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Messages to customers and partners: a template for each event × channel × language (an SMS, a WhatsApp message and
 * a letter are written differently), and a log of everything sent. Filled with ready texts to edit.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('message_templates', function (Blueprint $table) {
            $table->id();
            $table->string('event', 40);
            $table->string('channel', 20);
            $table->string('locale', 2);
            // A letter's subject; SMS and WhatsApp have none.
            $table->string('subject')->nullable();
            $table->text('body');
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->unique(['event', 'channel', 'locale']);
        });

        Schema::create('message_log', function (Blueprint $table) {
            $table->id();
            $table->string('event', 40)->nullable();
            $table->string('channel', 20);
            $table->string('locale', 2);
            // A phone (E.164) or an e-mail address.
            $table->string('recipient');
            $table->string('subject')->nullable();
            $table->text('body');
            $table->string('status', 20)->default('queued');
            $table->text('error')->nullable();
            // What it is about (an order); null for a test.
            $table->nullableMorphs('about');
            $table->foreignId('sent_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('sent_at')->nullable();
            $table->timestamps();
            $table->index(['status', 'created_at']);
        });

        $now = now();
        foreach (self::TEMPLATES as $event => $channels) {
            foreach ($channels as $channel => $locales) {
                foreach ($locales as $locale => $text) {
                    [$subject, $body] = is_array($text) ? $text : [null, $text];
                    DB::table('message_templates')->insert([
                        'event' => $event, 'channel' => $channel, 'locale' => $locale, 'subject' => $subject, 'body' => $body,
                        'is_active' => true, 'created_at' => $now, 'updated_at' => $now,
                    ]);
                }
            }
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('message_log');
        Schema::dropIfExists('message_templates');
    }

    /** A line whose {variable} comes out empty (no address on pickup) is left out when sent. */
    private const TEMPLATES = [
        'order_placed' => [
            'sms' => [
                'az' => 'Sifarişiniz №{number} qəbul olundu. {date}, {interval}. Məbləğ: {total}. Tel: {shop_phone}',
                'ru' => 'Ваш заказ №{number} принят. {date}, {interval}. Сумма: {total}. Тел: {shop_phone}',
            ],
            'whatsapp' => [
                'az' => "🌸 Salam, {name}!\nSifarişiniz *№{number}* qəbul olundu.\n\n📅 {date}, {interval}\n📍 {address}\n💳 Məbləğ: *{total}*\n\nSualınız olsa, elə buraya yazın.",
                'ru' => "🌸 Здравствуйте, {name}!\nВаш заказ *№{number}* принят.\n\n📅 {date}, {interval}\n📍 {address}\n💳 Сумма: *{total}*\n\nЕсли есть вопросы — пишите сюда.",
            ],
            'mail' => [
                'az' => ['Sifariş №{number} qəbul olundu', "Salam, {name}!\n\nSifarişiniz №{number} qəbul olundu.\n\nÇatdırılma: {date}, {interval}\nÜnvan: {address}\nMəbləğ: {total}\n\nSualınız olsa, zəng edin: {shop_phone}\n\n{shop_name}"],
                'ru' => ['Заказ №{number} принят', "Здравствуйте, {name}!\n\nВаш заказ №{number} принят.\n\nДоставка: {date}, {interval}\nАдрес: {address}\nСумма: {total}\n\nЕсли есть вопросы, звоните: {shop_phone}\n\n{shop_name}"],
            ],
        ],
        'order_confirmed' => [
            'sms' => [
                'az' => 'Sifariş №{number} təsdiqləndi. Çatdırılma: {date}, {interval}.',
                'ru' => 'Заказ №{number} подтверждён. Доставка: {date}, {interval}.',
            ],
            'whatsapp' => [
                'az' => "✅ {name}, sifarişiniz *№{number}* təsdiqləndi.\n📅 {date}, {interval}",
                'ru' => "✅ {name}, ваш заказ *№{number}* подтверждён.\n📅 {date}, {interval}",
            ],
            'mail' => [
                'az' => ['Sifariş №{number} təsdiqləndi', "Salam, {name}!\n\nSifarişiniz №{number} təsdiqləndi.\nÇatdırılma: {date}, {interval}\n\n{shop_name}"],
                'ru' => ['Заказ №{number} подтверждён', "Здравствуйте, {name}!\n\nВаш заказ №{number} подтверждён.\nДоставка: {date}, {interval}\n\n{shop_name}"],
            ],
        ],
        'order_ready' => [
            'sms' => [
                'az' => 'Sifariş №{number} hazırdır, tezliklə yola düşəcək.',
                'ru' => 'Заказ №{number} собран и скоро выедет к вам.',
            ],
            'whatsapp' => [
                'az' => '💐 {name}, buketiniz hazırdır! Sifariş *№{number}* tezliklə yola düşəcək.',
                'ru' => '💐 {name}, ваш букет готов! Заказ *№{number}* скоро выедет к вам.',
            ],
            'mail' => [
                'az' => ['Sifariş №{number} hazırdır', "Salam, {name}!\n\nBuketiniz hazırdır, sifariş №{number} tezliklə yola düşəcək.\n\n{shop_name}"],
                'ru' => ['Заказ №{number} собран', "Здравствуйте, {name}!\n\nВаш букет готов, заказ №{number} скоро выедет к вам.\n\n{shop_name}"],
            ],
        ],
        'order_delivered' => [
            'sms' => [
                'az' => 'Sifariş №{number} çatdırıldı. Bizi seçdiyiniz üçün təşəkkür edirik!',
                'ru' => 'Заказ №{number} доставлен. Спасибо, что выбрали нас!',
            ],
            'whatsapp' => [
                'az' => "🎉 Sifariş *№{number}* çatdırıldı!\nBizi seçdiyiniz üçün təşəkkür edirik, {name} 🌷",
                'ru' => "🎉 Заказ *№{number}* доставлен!\nСпасибо, что выбрали нас, {name} 🌷",
            ],
            'mail' => [
                'az' => ['Sifariş №{number} çatdırıldı', "Salam, {name}!\n\nSifarişiniz №{number} çatdırıldı. Bizi seçdiyiniz üçün təşəkkür edirik!\n\n{shop_name}"],
                'ru' => ['Заказ №{number} доставлен', "Здравствуйте, {name}!\n\nВаш заказ №{number} доставлен. Спасибо, что выбрали нас!\n\n{shop_name}"],
            ],
        ],
        'order_cancelled' => [
            'sms' => [
                'az' => 'Sifariş №{number} ləğv edildi. Səbəb: {reason}. Tel: {shop_phone}',
                'ru' => 'Заказ №{number} отменён. Причина: {reason}. Тел: {shop_phone}',
            ],
            'whatsapp' => [
                'az' => "Təəssüf ki, sifariş *№{number}* ləğv edildi.\nSəbəb: {reason}\n\nSualınız olsa, buraya yazın və ya zəng edin: {shop_phone}",
                'ru' => "К сожалению, заказ *№{number}* отменён.\nПричина: {reason}\n\nЕсли есть вопросы — напишите сюда или позвоните: {shop_phone}",
            ],
            'mail' => [
                'az' => ['Sifariş №{number} ləğv edildi', "Salam, {name}!\n\nTəəssüf ki, sifarişiniz №{number} ləğv edildi.\nSəbəb: {reason}\n\nSualınız olsa, zəng edin: {shop_phone}\n\n{shop_name}"],
                'ru' => ['Заказ №{number} отменён', "Здравствуйте, {name}!\n\nК сожалению, ваш заказ №{number} отменён.\nПричина: {reason}\n\nЕсли есть вопросы, звоните: {shop_phone}\n\n{shop_name}"],
            ],
        ],
    ];
};
