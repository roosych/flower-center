<?php

namespace Tests\Feature\Messages;

use App\Enums\MessageEvent;
use App\Enums\Permission;
use App\Messaging\Contracts\WhatsAppSender;
use App\Messaging\Messenger;
use App\Messaging\Recipient;
use App\Messaging\Render;
use App\Messaging\SmsText;
use App\Models\Category;
use App\Models\Customer;
use App\Models\MessageLog;
use App\Models\Order;
use App\Models\Product;
use App\Sms\Contracts\SmsSender;
use App\Support\SiteSettings;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

class MessageTest extends TestCase
{
    use RefreshDatabase;

    public function test_an_sms_goes_in_latin_letters(): void
    {
        $this->assertSame('Zakaz N1024 prinyat. Summa: 115,00 AZN', SmsText::latin('Заказ №1024 принят. Сумма: 115,00 ₼'));
        $this->assertSame('Sifarisiniz qebul olundu, Lale', SmsText::latin('Sifarişiniz qəbul olundu, Lalə 🌸'));
        $this->assertSame(['length' => 160, 'parts' => 1], SmsText::measure(str_repeat('a', 160)));
        $this->assertSame(['length' => 161, 'parts' => 2], SmsText::measure(str_repeat('a', 161)));
        $this->assertSame(['length' => 2, 'parts' => 1], SmsText::measure('€'));

        // One line (an SMS): an empty value goes with its label and the punctuation is tidied; several lines: the line goes.
        $values = ['date' => '02.12.2026', 'interval' => null, 'total' => '85,00 ₼', 'shop_phone' => null, 'address' => ''];
        $this->assertSame('Принят. 02.12.2026. Сумма: 85,00 ₼.', Render::text('Принят. {date}, {interval}. Сумма: {total}. Тел: {shop_phone}', $values));
        $this->assertSame("Принят.\nСумма: 85,00 ₼", Render::text("Принят.\n📍 {address}\nСумма: {total}", $values));
    }

    public function test_templates_are_edited_previewed_and_tried(): void
    {
        $this->actingAsSuperAdmin();
        $this->getJson('/api/v1/admin/messages/templates')->assertOk()
            ->assertJsonCount(30, 'data.templates')
            ->assertJsonPath('data.channels.0', ['code' => 'sms', 'enabled' => false, 'driver' => 'array'])
            ->assertJsonPath('data.events.4.variables.9', 'reason');

        // Only the event's variables; a letter needs a subject, an SMS has none.
        $this->putJson('/api/v1/admin/messages/templates/order_placed/sms/ru', ['body' => 'Заказ {number}, {promo}'])->assertJsonValidationErrors('body');
        $this->putJson('/api/v1/admin/messages/templates/order_placed/sms/ru', ['subject' => 'x', 'body' => 'x'])->assertJsonValidationErrors('subject');
        $this->putJson('/api/v1/admin/messages/templates/order_placed/mail/ru', ['body' => 'x'])->assertJsonValidationErrors('subject');
        $this->putJson('/api/v1/admin/messages/templates/order_placed/sms/ru', ['body' => "{name}, заказ №{number} принят 🌸\nАдрес: {address}"])->assertOk();

        // A line whose variable is empty is left out; the SMS comes out in Latin letters.
        $this->postJson('/api/v1/admin/messages/preview', ['event' => 'order_placed', 'channel' => 'sms', 'locale' => 'ru', 'body' => "{name}, заказ №{number}\nКупон: {promo}"])->assertOk()
            ->assertJsonPath('data.body', "Aysel, zakaz N1024\nKupon: {promo}")->assertJsonPath('data.sms.parts', 1);

        // A test goes out even with the channel off, and is logged.
        $this->postJson('/api/v1/admin/messages/templates/order_placed/sms/ru/test', ['to' => '+994501112233'])->assertOk()
            ->assertJsonPath('data.status', 'sent')->assertJsonPath('data.body', "Aysel, zakaz N1024 prinyat\nAdres: ul. Nizami 10, kv. 5");
        $this->assertSame("Aysel, zakaz N1024 prinyat\nAdres: ul. Nizami 10, kv. 5", app(SmsSender::class)->last('+994501112233'));
        Mail::fake();
        $this->postJson('/api/v1/admin/messages/templates/order_placed/mail/az/test', ['to' => 'aysel@example.com'])->assertOk()->assertJsonPath('data.subject', 'Sifariş №1024 qəbul olundu');
        $this->postJson('/api/v1/admin/messages/templates/order_placed/whatsapp/az/test', ['to' => 'aysel@example.com'])->assertJsonValidationErrors('to');
        $this->getJson('/api/v1/admin/messages/log?filter[channel]=sms')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.recipient', '+994501112233');
    }

    public function test_an_event_goes_once_by_phone_in_the_recipients_language(): void
    {
        app(SiteSettings::class)->put('messages', ['sms_enabled' => true, 'whatsapp_enabled' => true, 'mail_enabled' => true]);
        app(SiteSettings::class)->put('shop', ['phone' => '+994501234567']);
        Mail::fake();
        $values = ['name' => 'Айсель', 'number' => '1050', 'date' => '08.03.2027', 'interval' => '10:00–12:00', 'total' => '90,00 ₼', 'address' => null];
        $channels = fn ($sent) => $sent->map(fn (MessageLog $l) => $l->channel->value)->all();

        // WhatsApp, not an SMS as well; no e-mail: no letter.
        $sent = app(Messenger::class)->send(MessageEvent::OrderPlaced, new Recipient('+994501112233', null, 'ru'), $values);
        $this->assertSame(['whatsapp'], $channels($sent));
        $this->assertSame([], app(SmsSender::class)->sent);
        $whatsapp = app(WhatsAppSender::class)->sent[0]['text'];
        $this->assertStringContainsString('Здравствуйте, Айсель!', $whatsapp);
        $this->assertStringNotContainsString('📍', $whatsapp);

        // With an e-mail a letter goes besides.
        $sent = app(Messenger::class)->send(MessageEvent::OrderPlaced, new Recipient('+994501112233', 'aysel@example.com', 'ru'), $values);
        $this->assertSame(['whatsapp', 'mail'], $channels($sent));

        // A number not on WhatsApp: when that message fails for good, an SMS goes instead.
        app(WhatsAppSender::class)->failing = ['+994505556677'];
        try {
            app(Messenger::class)->send(MessageEvent::OrderPlaced, new Recipient('+994505556677', null, 'ru'), $values);
        } catch (\RuntimeException) {
            // The sync queue rethrows after the job's failed() ran.
        }
        $this->assertSame(['failed', 'sent'], MessageLog::query()->where('recipient', '+994505556677')->orderBy('id')->pluck('status')->map->value->all());
        $this->assertStringStartsWith('Vash zakaz N1050 prinyat.', app(SmsSender::class)->last('+994505556677'));

        // WhatsApp off, or its template off: an SMS; a language without one falls back to Azerbaijani.
        $this->actingAsSuperAdmin();
        $this->putJson('/api/v1/admin/messages/templates/order_placed/whatsapp/ru', ['body' => 'x', 'is_active' => false])->assertOk();
        $this->putJson('/api/v1/admin/messages/templates/order_placed/whatsapp/az', ['body' => 'x', 'is_active' => false])->assertOk();
        $sent = app(Messenger::class)->send(MessageEvent::OrderPlaced, new Recipient('+994501112233', null, 'ru'), $values);
        $this->assertSame(['sms'], $channels($sent));
        $this->putJson('/api/v1/admin/messages/templates/order_placed/sms/ru', ['body' => 'x', 'is_active' => false])->assertOk();
        $sent = app(Messenger::class)->send(MessageEvent::OrderPlaced, new Recipient('+994501112233', null, 'ru'), $values);
        $this->assertSame('az', $sent[0]->locale);
        $this->assertNull(Order::query()->first());
    }

    public function test_an_order_tells_its_customer_once_per_status(): void
    {
        $this->travelTo(CarbonImmutable::parse('2026-12-01 06:00:00', 'UTC'));
        $this->actingAsSuperAdmin();
        app(SiteSettings::class)->put('messages', ['sms_enabled' => true]);
        $category = Category::create(['name' => ['az' => 'Buketlər']]);
        $bouquet = Product::create(['type' => 'bouquet', 'name' => ['az' => 'Zəriflik'], 'category_id' => $category->id, 'price' => 8500, 'is_active' => true]);
        Customer::create(['name' => 'Айсель', 'phone' => '+994501112233', 'locale' => 'ru']);

        $order = $this->postJson('/api/v1/admin/orders', [
            'source' => 'phone', 'customer' => ['name' => 'Айсель', 'phone' => '+994501112233'], 'fulfilment' => 'pickup', 'delivery_date' => '2026-12-02',
            'items' => [['product_id' => $bouquet->id]],
        ])->assertCreated()->json('data');
        // Russian, in Latin letters; pickup: no address line.
        $this->assertStringStartsWith("Vash zakaz N{$order['number']} prinyat. 02.12.2026", app(SmsSender::class)->last('+994501112233'));
        // With the link to the order's page, in the customer's language.
        $token = Order::query()->whereKey($order['id'])->value('public_token');
        $this->assertStringEndsWith(" Status: http://localhost:3000/ru/o/{$token}", app(SmsSender::class)->last('+994501112233'));

        // By default "confirmed" and "ready" are off; "ready" switched on goes once, however the order is moved.
        $this->getJson('/api/v1/admin/messages/templates')->assertJsonPath('data.events.1.enabled', false)->assertJsonPath('data.events.2.enabled', false);
        $this->patchJson('/api/v1/admin/messages/events/order_ready', ['enabled' => true])->assertOk();
        foreach (['confirmed', 'ready', 'confirmed', 'ready'] as $status) {
            $this->postJson("/api/v1/admin/orders/{$order['id']}/status", ['status' => $status])->assertOk();
        }
        $this->getJson("/api/v1/admin/orders/{$order['id']}/messages")->assertOk()
            ->assertJsonCount(2, 'data')->assertJsonPath('data.0.event', 'order_ready')->assertJsonPath('data.1.event', 'order_placed');
        $this->assertCount(2, app(SmsSender::class)->sent);

        // An order marked not to notify tells nobody, from the start or after it is switched off.
        $quiet = $this->postJson('/api/v1/admin/orders', [
            'source' => 'phone', 'customer' => ['name' => 'Айсель', 'phone' => '+994501112233'], 'fulfilment' => 'pickup', 'delivery_date' => '2026-12-02',
            'items' => [['product_id' => $bouquet->id]], 'notify' => false,
        ])->assertCreated()->assertJsonPath('data.notify', false)->json('data');
        $this->postJson("/api/v1/admin/orders/{$quiet['id']}/status", ['status' => 'ready'])->assertOk();
        $this->patchJson("/api/v1/admin/orders/{$order['id']}", [
            'customer' => ['name' => 'Айсель', 'phone' => '+994501112233'], 'fulfilment' => 'pickup', 'delivery_date' => '2026-12-02', 'notify' => false,
        ])->assertOk();
        $this->postJson("/api/v1/admin/orders/{$order['id']}/status", ['status' => 'delivered'])->assertOk();
        $this->assertCount(2, app(SmsSender::class)->sent);
    }

    public function test_messages_need_permission(): void
    {
        $this->actingAsStaff(Permission::MessagesView);
        $this->getJson('/api/v1/admin/messages/templates')->assertOk();
        $this->getJson('/api/v1/admin/messages/log')->assertOk();
        $this->putJson('/api/v1/admin/messages/templates/order_placed/sms/ru', ['body' => 'x'])->assertForbidden();
        $this->patchJson('/api/v1/admin/messages/channels', ['sms_enabled' => true])->assertForbidden();

        $this->actingAsStaff(Permission::MessagesManage, Permission::MessagesView);
        $this->patchJson('/api/v1/admin/messages/channels', ['sms_enabled' => true])->assertOk()->assertJsonPath('data.sms_enabled', true);
    }
}
