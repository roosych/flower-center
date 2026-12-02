<?php

namespace Tests\Feature\Orders;

use App\Enums\Permission;
use App\Messaging\Contracts\TelegramSender;
use App\Models\Category;
use App\Models\Customer;
use App\Models\DeliverySlot;
use App\Models\DeliveryZone;
use App\Models\FlowerColor;
use App\Models\Order;
use App\Models\Packaging;
use App\Models\Partner;
use App\Models\PaymentMethod;
use App\Models\Product;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Arr;
use Tests\TestCase;

class OrderTest extends TestCase
{
    use RefreshDatabase;

    private const ALL = [Permission::OrdersView, Permission::OrdersCreate, Permission::OrdersUpdate, Permission::OrdersStatus];

    // Baku centre, and a day ahead so windows are open: 2026-12-02 is a Wednesday.
    private const CENTER = [40.3703, 49.8352];

    private const DAY = '2026-12-02';

    private Product $bouquet;

    private Product $roses;

    private Product $chocolate;

    private DeliveryZone $zone;

    private DeliverySlot $morning;

    protected function setUp(): void
    {
        parent::setUp();
        // 1 December, 10:00 in Baku.
        $this->travelTo(CarbonImmutable::parse('2026-12-01 06:00:00', 'UTC'));

        $category = Category::create(['name' => ['az' => 'Buketlər']]);
        $this->bouquet = Product::create(['type' => 'bouquet', 'name' => ['az' => 'Zəriflik', 'ru' => 'Нежность'], 'category_id' => $category->id, 'price' => 8500]);
        $this->roses = Product::create(['type' => 'constructor', 'name' => ['az' => 'Güllər'], 'category_id' => $category->id, 'stems_min' => 5, 'stems_max' => 101, 'stems_default' => 25, 'sale_percent' => 10]);
        $this->roses->stemOptions()->create(['height' => 50, 'stem_price' => 400, 'is_default' => true]);
        $tall = $this->roses->stemOptions()->create(['height' => 70, 'stem_price' => 600]);
        $this->roses->colors()->create(['flower_color_id' => FlowerColor::idOf('qirmizi')]);
        $box = Packaging::create(['name' => ['az' => 'Qutu'], 'price' => 1500]);
        $this->roses->packagings()->attach($box->id, ['is_default' => false]);
        $this->roses->setAttribute('tall_id', $tall->id);
        $this->chocolate = Product::create(['type' => 'addon', 'name' => ['az' => 'Şokolad'], 'price' => 1200]);

        $this->zone = DeliveryZone::create([
            'name' => ['az' => 'Mərkəz'], 'shape' => 'circle', 'center_lat' => self::CENTER[0], 'center_lng' => self::CENTER[1], 'radius_m' => 5000,
            'price' => 500, 'free_from' => 15000, 'min_order' => 5000, 'lead_minutes' => 120,
        ]);
        $this->zone->syncArea();
        $this->morning = DeliverySlot::create(['starts_at' => '10:00', 'ends_at' => '12:00', 'weekdays' => [1, 2, 3, 4, 5, 6, 7], 'capacity' => 1]);
        DeliverySlot::create(['starts_at' => '18:00', 'ends_at' => '20:00', 'weekdays' => [1, 2, 3, 4, 5, 6, 7], 'price' => 300]);
    }

    private function checkout(array $overrides = []): array
    {
        return array_replace_recursive([
            'customer' => ['name' => 'Aysel', 'phone' => '+994501234567'],
            'recipient' => ['name' => 'Leyla', 'phone' => '+994551112233'],
            'fulfilment' => 'delivery',
            'lat' => 40.372, 'lng' => 49.84,
            'address' => 'Nizami küç. 10, mən. 5',
            'delivery_date' => self::DAY,
            'delivery_slot_id' => $this->morning->id,
            'items' => [['product_id' => $this->bouquet->id]],
            'card_text' => 'Ad günün mübarək!',
            'locale' => 'ru',
        ], $overrides);
    }

    public function test_the_storefront_places_an_order_priced_on_the_server(): void
    {
        $number = $this->postJson('/api/v1/store/orders', $this->checkout([
            'items' => [
                ['product_id' => $this->bouquet->id, 'quantity' => 1, 'unit_price' => 1],
                ['product_id' => $this->chocolate->id, 'quantity' => 2],
            ],
        ]))->assertCreated()
            // 85 + 2 × 12 = 109 ₼, below 150 ₼: delivery 5 ₼.
            ->assertJsonPath('data.total', 11400)
            ->assertJsonPath('data.payment_status', 'pending')
            ->assertJsonPath('data.payment_url', null)
            ->json('data.number');

        $order = Order::query()->where('number', $number)->with(['items', 'payments', 'customer'])->first();
        $this->assertSame('site', $order->source->value);
        $this->assertSame('new', $order->status->value);
        $this->assertSame('Mərkəz', $order->getTranslation('zone_name', 'az'));
        $this->assertSame(['10:00', '12:00'], [$order->slotFrom(), $order->slotTo()]);
        $this->assertSame([10900, 500, 0], [$order->items_total, $order->delivery_price, $order->slot_price]);
        $this->assertSame('Aysel', $order->customer->name);
        $this->assertCount(1, $order->payments);
        $this->assertSame(['cash', 11400, 'pending'], [$order->payments[0]->gateway, $order->payments[0]->amount, $order->payments[0]->status->value]);
        $this->assertSame(2, $order->items[1]->quantity);
    }

    public function test_the_customer_follows_the_order_on_its_own_page(): void
    {
        $placed = $this->postJson('/api/v1/store/orders', $this->checkout([
            'items' => [['product_id' => $this->roses->id, 'stems' => 25]],
        ]))->assertCreated()->json('data');
        $order = Order::query()->where('number', $placed['number'])->first();
        $this->assertMatchesRegularExpression('/^[A-Za-z0-9]{10}$/', $order->public_token);
        $this->assertSame('/ru/o/'.$order->public_token, $placed['path']);

        $page = $this->getJson("/api/v1/store/orders/{$order->public_token}?locale=az")->assertOk()
            ->assertJsonPath('data.number', $order->number)
            ->assertJsonPath('data.status', 'new')
            ->assertJsonPath('data.fulfilment', 'delivery')
            ->assertJsonPath('data.delivery_date', self::DAY)
            ->assertJsonPath('data.slot', ['from' => '10:00', 'to' => '12:00'])
            ->assertJsonPath('data.recipient_name', 'Leyla')
            ->assertJsonPath('data.address', 'Nizami küç. 10, mən. 5')
            ->assertJsonPath('data.card_text', 'Ad günün mübarək!')
            ->assertJsonPath('data.items.0.name', 'Güllər')
            ->assertJsonPath('data.payment.paid', false)
            ->json('data');
        $this->assertStringContainsString('25', $page['items'][0]['details']);
        // No prices, no phones, nothing the team wrote for itself.
        $json = json_encode($page);
        foreach (['total', 'price', 'phone', 'staff_note', 'comment', 'cancel_reason', '+99455', '+99450'] as $secret) {
            $this->assertStringNotContainsString($secret, $json);
        }

        // It follows the board.
        $this->actingAsStaff(...self::ALL);
        $this->getJson("/api/v1/admin/orders/{$order->id}")->assertJsonPath('data.status_url', 'http://localhost:3000/ru/o/'.$order->public_token);
        $this->postJson("/api/v1/admin/orders/{$order->id}/status", ['status' => 'delivered'])->assertOk();
        $this->getJson("/api/v1/store/orders/{$order->public_token}")->assertJsonPath('data.status', 'delivered')
            ->assertJsonPath('data.delivered_at', now()->toIso8601String());

        // Another key, or a number, opens nothing.
        $this->getJson('/api/v1/store/orders/AAAAAAAAAA')->assertNotFound();
        $this->getJson("/api/v1/store/orders/{$order->number}")->assertNotFound();
    }

    public function test_a_constructor_is_priced_by_its_choice_and_copied_in(): void
    {
        $tall = $this->roses->stemOptions()->where('stem_price', 600)->value('id');
        $box = $this->roses->packagings()->value('packagings.id');

        $number = $this->postJson('/api/v1/store/orders', $this->checkout([
            'items' => [['product_id' => $this->roses->id, 'stems' => 51, 'stem_option_id' => $tall, 'packaging_id' => $box]],
        ]))->assertCreated()->json('data.number');

        // 51 × 6 + 15 = 321 ₼, −10% = 288.9 → 289 ₼; free delivery from 150 ₼.
        $item = Order::query()->where('number', $number)->first()->items()->first();
        $this->assertSame([32100, 10, 28900, 28900], [$item->base_price, $item->sale_percent, $item->unit_price, $item->total]);
        $this->assertSame(51, $item->details['stems']);
        $this->assertSame('70 sm', $item->details['stem_option']['az']);
        $this->assertSame('Qutu', $item->details['packaging']['az']);
        $this->assertSame(0, Order::query()->where('number', $number)->value('delivery_price'));

        $this->postJson('/api/v1/store/orders', $this->checkout(['items' => [['product_id' => $this->roses->id, 'stems' => 2]]]))
            ->assertUnprocessable()->assertJsonValidationErrors('items.0.stems');
    }

    public function test_a_wrapping_taken_off_sale_is_not_sold_on_the_site(): void
    {
        $box = $this->roses->packagings->first();
        $ribbon = Packaging::create(['name' => ['az' => 'Lent'], 'price' => 0, 'is_active' => false]);
        $this->roses->packagings()->attach($ribbon->id, ['is_default' => true]);
        $box->update(['is_active' => false]);
        $roses = fn (array $line = []) => ['items' => [['product_id' => $this->roses->id, 'stems' => 25, ...$line]]];

        // Asked for by id: refused on the site; nothing chosen and every wrapping off: none, not one switched off.
        $this->postJson('/api/v1/store/orders', $this->checkout($roses(['packaging_id' => $box->id])))
            ->assertUnprocessable()->assertJsonValidationErrors('items.0.packaging_id');
        $number = $this->postJson('/api/v1/store/orders', $this->checkout($roses()))->assertCreated()->json('data.number');
        $this->assertNull(Order::query()->where('number', $number)->first()->items->first()->choice['packaging_id']);

        // Back on: the one that is on is the default, though the switched-off ribbon is marked default.
        $box->update(['is_active' => true]);
        $evening = DeliverySlot::query()->where('starts_at', '18:00')->value('id');
        $number = $this->postJson('/api/v1/store/orders', $this->checkout([...$roses(), 'delivery_slot_id' => $evening]))->assertCreated()->json('data.number');
        $this->assertSame($box->id, Order::query()->where('number', $number)->first()->items->first()->choice['packaging_id']);

        // Staff may still sell the one that is off (found in the back room).
        $this->actingAsStaff(...self::ALL);
        $this->postJson('/api/v1/admin/orders/quote', $this->checkout($roses(['packaging_id' => $ribbon->id])))->assertOk();
    }

    public function test_a_site_order_does_not_rewrite_someone_elses_card(): void
    {
        $customer = Customer::create(['name' => 'Aysel', 'phone' => '+994501234567', 'email' => 'aysel@mail.az']);
        $evening = DeliverySlot::query()->where('starts_at', '18:00')->value('id');

        // Someone types her phone with their own name and email: her card stays hers; the order shows what was typed.
        $this->postJson('/api/v1/store/orders', $this->checkout(['customer' => ['name' => 'Kimsə', 'email' => 'x@evil.az']]))->assertCreated();
        $this->assertSame(['Aysel', 'aysel@mail.az'], [$customer->fresh()->name, $customer->fresh()->email]);
        $this->assertSame('Kimsə', Order::query()->latest('id')->value('customer_name'));

        // What the card lacks, an order fills.
        $customer->update(['email' => null]);
        $this->postJson('/api/v1/store/orders', $this->checkout(['delivery_slot_id' => $evening, 'customer' => ['email' => 'new@mail.az']]))->assertCreated();
        $this->assertSame('new@mail.az', $customer->fresh()->email);

        // Staff corrected the card in its own screen: an order taken or saved later does not put the old name back.
        $customer->update(['name' => 'Aysel Məmmədova (VIP)']);
        $this->actingAsStaff(...self::ALL);
        $id = $this->postJson('/api/v1/admin/orders', $this->checkout(['fulfilment' => 'pickup', 'delivery_slot_id' => null]))->assertCreated()->json('data.id');
        $this->patchJson("/api/v1/admin/orders/{$id}", collect($this->checkout(['fulfilment' => 'pickup', 'delivery_slot_id' => null, 'address' => null]))->except('items')->all())->assertOk();
        $this->assertSame('Aysel Məmmədova (VIP)', $customer->fresh()->name);
        $this->assertSame('Aysel', Order::query()->find($id)->customer_name);
    }

    public function test_the_storefront_is_held_to_the_rules(): void
    {
        // Below the zone's minimum (50 ₼).
        $this->postJson('/api/v1/store/orders', $this->checkout(['items' => [['product_id' => $this->chocolate->id]]]))
            ->assertUnprocessable()->assertJsonValidationErrors('items');
        // Outside every zone.
        $this->postJson('/api/v1/store/orders', $this->checkout(['lat' => 40.68, 'lng' => 46.36]))
            ->assertUnprocessable()->assertJsonValidationErrors('delivery_zone_id');
        // A hidden product.
        $this->bouquet->update(['is_active' => false]);
        $this->postJson('/api/v1/store/orders', $this->checkout())->assertUnprocessable()->assertJsonValidationErrors('items.0.product_id');
        $this->bouquet->update(['is_active' => true]);
        // Today 10:00 has begun: too late.
        $this->postJson('/api/v1/store/orders', $this->checkout(['delivery_date' => '2026-12-01']))
            ->assertUnprocessable()->assertJsonValidationErrors('delivery_slot_id');
        // The morning window takes one order a day.
        $this->postJson('/api/v1/store/orders', $this->checkout())->assertCreated();
        $this->postJson('/api/v1/store/orders', $this->checkout())->assertUnprocessable()->assertJsonValidationErrors('delivery_slot_id');
        $this->getJson('/api/v1/store/delivery/slots?date='.self::DAY)->assertJsonPath('data.slots.0.reason', 'full')->assertJsonPath('data.slots.0.booked', 1);
        // A phone that is not Azerbaijani.
        $this->postJson('/api/v1/store/orders', $this->checkout(['customer' => ['phone' => '12345']]))->assertUnprocessable()->assertJsonValidationErrors('customer.phone');
        // Not years ahead: as far as the site offers days.
        $this->postJson('/api/v1/store/orders', $this->checkout(['delivery_date' => '2099-01-01']))->assertUnprocessable()->assertJsonValidationErrors('delivery_date');
        // A pickup from the site comes with its time (without one it could land on a day off); staff may leave it out.
        $pickup = ['fulfilment' => 'pickup', 'lat' => null, 'lng' => null, 'address' => null, 'delivery_slot_id' => null, 'customer' => ['phone' => '+994507654321']];
        $this->postJson('/api/v1/store/orders', $this->checkout($pickup))->assertUnprocessable()->assertJsonValidationErrors('delivery_slot_id');
    }

    public function test_odd_queries_from_the_site_are_turned_down_not_crashed_on(): void
    {
        // Arrays where words are expected, a date PostgreSQL cannot hold: a refusal or the default, never an error 500.
        $this->getJson('/api/v1/store/products?locale[]=az')->assertOk();
        $this->getJson('/api/v1/store/categories?locale[]=az')->assertOk();
        $this->getJson('/api/v1/store/products?color[]=a')->assertUnprocessable();
        $this->getJson('/api/v1/store/products?category[]=a')->assertUnprocessable();
        $this->getJson('/api/v1/store/delivery/slots?date=0000-01-01')->assertUnprocessable();
    }

    public function test_one_phone_places_only_a_few_orders_on_the_site(): void
    {
        $this->bouquet->update(['is_active' => true]);
        $evening = DeliverySlot::query()->where('starts_at', '18:00')->value('id');
        $order = fn (string $phone = '+994501234567') => $this->postJson('/api/v1/store/orders', $this->checkout(['delivery_slot_id' => $evening, 'customer' => ['phone' => $phone]]));

        foreach (range(1, 3) as $i) {
            $order()->assertCreated();
        }
        // The confirmation goes to that phone, and fakes would fill the windows: the fourth in an hour is refused.
        $order()->assertUnprocessable()->assertJsonValidationErrors('customer.phone');
        $order('+994557778899')->assertCreated();

        // An hour on: two more, then the day's five are reached.
        $this->travel(61)->minutes();
        $order()->assertCreated();
        $order()->assertCreated();
        $this->travel(61)->minutes();
        $order()->assertUnprocessable()->assertJsonValidationErrors('customer.phone');

        // Staff are not held.
        $this->actingAsStaff(...self::ALL);
        $this->postJson('/api/v1/admin/orders', [...$this->checkout(['delivery_slot_id' => $evening]), 'source' => 'phone'])->assertCreated();
    }

    public function test_the_checkout_works_out_its_sums_as_it_is_filled_in(): void
    {
        // Only the cart so far: the goods, no delivery yet.
        $this->postJson('/api/v1/store/orders/quote?locale=ru', ['fulfilment' => 'delivery', 'delivery_date' => self::DAY, 'items' => [['product_id' => $this->chocolate->id, 'quantity' => 2]]])
            ->assertOk()
            ->assertJsonPath('data.items_total', 2400)
            ->assertJsonPath('data.delivery_price', 0)
            ->assertJsonPath('data.zone', null)
            ->assertJsonPath('data.min_order_left', 0)
            ->assertJsonPath('data.lines.0.name', 'Şokolad');

        // The zone chosen: 24 ₼ is 26 ₼ short of its 50 ₼ minimum (not an error here), 126 ₼ short of free delivery.
        $this->postJson('/api/v1/store/orders/quote', ['fulfilment' => 'delivery', 'delivery_zone_id' => $this->zone->id, 'items' => [['product_id' => $this->chocolate->id, 'quantity' => 2]]])
            ->assertOk()
            ->assertJsonPath('data.delivery_price', 500)
            ->assertJsonPath('data.min_order_left', 2600)
            ->assertJsonPath('data.free_delivery_left', 12600)
            ->assertJsonPath('data.total', 2900);

        // Free delivery still tells what it would have cost; the evening window adds its charge.
        $evening = DeliverySlot::query()->where('price', 300)->value('id');
        $this->postJson('/api/v1/store/orders/quote', ['fulfilment' => 'delivery', 'delivery_zone_id' => $this->zone->id, 'delivery_date' => self::DAY, 'delivery_slot_id' => $evening, 'items' => [['product_id' => $this->bouquet->id, 'quantity' => 2]]])
            ->assertOk()
            ->assertJsonPath('data.delivery_price', 0)
            ->assertJsonPath('data.delivery_full_price', 500)
            ->assertJsonPath('data.slot_price', 300)
            ->assertJsonPath('data.free_delivery_left', 0);
    }

    public function test_the_address_may_be_left_to_the_recipient(): void
    {
        $this->postJson('/api/v1/store/orders', $this->checkout(['address' => null]))
            ->assertUnprocessable()->assertJsonValidationErrors('address');
        $this->postJson('/api/v1/store/orders', $this->checkout(['address' => null, 'address_from_recipient' => true, 'recipient' => ['phone' => null]]))
            ->assertUnprocessable()->assertJsonValidationErrors('recipient.phone');

        $number = $this->postJson('/api/v1/store/orders', $this->checkout(['address' => null, 'address_from_recipient' => true]))
            ->assertCreated()->json('data.number');
        $order = Order::query()->where('number', $number)->first();
        $this->assertTrue($order->address_from_recipient);
        $this->assertNull($order->address);
    }

    public function test_a_new_order_is_posted_to_the_staff_group(): void
    {
        config(['app.admin_url' => 'https://admin.example.az', 'telegram.locale' => 'ru']);
        $telegram = app(TelegramSender::class);

        $this->postJson('/api/v1/store/orders', $this->checkout([
            'items' => [['product_id' => $this->chocolate->id, 'quantity' => 2], ['product_id' => $this->roses->id, 'stems' => 7]],
            'comment' => 'Позвонить за час <до>',
        ]))->assertCreated();

        $this->assertCount(1, $telegram->sent);
        ['html' => $post, 'button' => $button] = $telegram->sent[0];
        $order = Order::query()->latest('id')->first();
        $this->assertStringStartsWith("<b>Новый заказ №{$order->number}</b> · с сайта", $post);
        $this->assertStringContainsString('Когда: 02.12.2026, 10:00–12:00', $post);
        $this->assertStringContainsString('Адрес: Mərkəz — Nizami küç. 10, mən. 5', $post);
        $this->assertStringContainsString('Покупатель: Aysel, +994501234567', $post);
        $this->assertStringContainsString('Получатель: Leyla, +994551112233', $post);
        $this->assertStringContainsString('• Güllər — 7 шт', $post);
        $this->assertStringContainsString('• Şokolad × 2', $post);
        // The customer's text is escaped: Telegram would refuse a stray tag.
        $this->assertStringContainsString('Комментарий: Позвонить за час &lt;до&gt;', $post);
        // The order behind a button, not in the text.
        $this->assertSame(['text' => 'Открыть заказ', 'url' => "https://admin.example.az/orders/{$order->id}"], $button);
        $this->assertStringNotContainsString('<a href', $post);

        // Taken by staff: the source and who took it; an edit posts nothing.
        $this->actingAsStaff(...self::ALL);
        $pickup = $this->checkout(['source' => 'instagram', 'delivery_slot_id' => null, 'fulfilment' => 'pickup']);
        $id = $this->postJson('/api/v1/admin/orders', $pickup)->assertCreated()->json('data.id');
        $this->assertCount(2, $telegram->sent);
        $this->assertMatchesRegularExpression('/· из Instagram · .+\n/', $telegram->sent[1]['html']);
        $this->assertStringContainsString("\nСамовывоз\n", $telegram->sent[1]['html']);
        $this->patchJson("/api/v1/admin/orders/{$id}", [...$pickup, 'staff_note' => 'VIP'])->assertOk();
        $this->assertCount(2, $telegram->sent);

        // In development the panel is on localhost: Telegram takes no such button, the link goes into the text.
        config(['app.admin_url' => 'http://localhost:3010']);
        $this->postJson('/api/v1/admin/orders', $pickup)->assertCreated();
        $this->assertNull($telegram->sent[2]['button']);
        $this->assertStringContainsString('<a href="http://localhost:3010/orders/', $telegram->sent[2]['html']);
    }

    public function test_staff_take_an_order_by_phone_with_a_discount_and_a_full_window(): void
    {
        $this->actingAsStaff(...self::ALL);
        $this->postJson('/api/v1/store/orders', $this->checkout())->assertCreated();

        // The morning window is full and it is too late for today — staff may still place it; pickup has no delivery charge.
        $this->postJson('/api/v1/admin/orders', $this->checkout(['source' => 'instagram', 'discount' => 1000, 'staff_note' => 'VIP', 'delivery_date' => '2026-12-01']))
            ->assertCreated()
            ->assertJsonPath('data.source', 'instagram')
            ->assertJsonPath('data.total', 8500 + 500 - 1000)
            ->assertJsonPath('data.staff_note', 'VIP');
        $this->postJson('/api/v1/admin/orders', $this->checkout(['fulfilment' => 'pickup', 'delivery_slot_id' => null, 'lat' => null, 'lng' => null]))
            ->assertCreated()
            ->assertJsonPath('data.total', 8500)
            ->assertJsonPath('data.zone', null);

        $this->postJson('/api/v1/admin/orders/quote', ['fulfilment' => 'delivery', 'delivery_zone_id' => $this->zone->id, 'delivery_date' => self::DAY, 'delivery_slot_id' => $this->morning->id, 'items' => [['product_id' => $this->roses->id]]])
            ->assertOk()
            // 25 × 4 + the box (its only wrapping) 15 = 115 → 104 ₼ on sale; delivery 5 ₼.
            ->assertJsonPath('data.items_total', 10400)
            ->assertJsonPath('data.total', 10900)
            ->assertJsonPath('data.lines.0.details.stems', 25);
    }

    public function test_an_edit_keeps_agreed_prices_unless_the_lines_are_sent(): void
    {
        $this->actingAsStaff(...self::ALL);
        $id = $this->postJson('/api/v1/admin/orders', $this->checkout())->assertCreated()->json('data.id');
        $this->bouquet->update(['price' => 9900]);

        $payload = collect($this->checkout(['address' => 'Yeni ünvan']))->except('items')->all();
        $this->patchJson("/api/v1/admin/orders/{$id}", $payload)->assertOk()
            ->assertJsonPath('data.address', 'Yeni ünvan')
            ->assertJsonPath('data.total', 9000);

        // Two bouquets at today's price: the open cash payment grows with it.
        $this->patchJson("/api/v1/admin/orders/{$id}", [...$payload, 'items' => [['product_id' => $this->bouquet->id, 'quantity' => 2]]])->assertOk()
            ->assertJsonPath('data.total', 19800)
            ->assertJsonPath('data.payments.0.amount', 19800)
            ->assertJsonCount(1, 'data.payments');
    }

    public function test_how_to_pay_and_the_discount_stay_as_the_site_or_the_money_left_them(): void
    {
        $method = PaymentMethod::query()->value('id');
        $other = PaymentMethod::forceCreate(['name' => ['az' => 'Kart kuryerə'], 'gateway' => 'cash', 'is_active' => true])->id;
        $siteNumber = $this->postJson('/api/v1/store/orders', $this->checkout())->assertCreated()->json('data.number');
        $site = Order::query()->where('number', $siteNumber)->value('id');
        $this->actingAsStaff(...self::ALL);
        $payload = collect($this->checkout(['address' => 'Yeni ünvan']))->except('items')->all();

        // A site order: the customer chose; other fields still change.
        $this->patchJson("/api/v1/admin/orders/{$site}", [...$payload, 'discount' => 1000])->assertUnprocessable()->assertJsonValidationErrors('discount');
        $this->patchJson("/api/v1/admin/orders/{$site}", [...$payload, 'payment_method_id' => $other])->assertUnprocessable()->assertJsonValidationErrors('payment_method_id');
        $this->patchJson("/api/v1/admin/orders/{$site}", [...$payload, 'discount' => 0, 'payment_method_id' => $method])->assertOk()->assertJsonPath('data.address', 'Yeni ünvan');

        // Taken by phone: free to change until it is paid in full.
        $phone = $this->postJson('/api/v1/admin/orders', $this->checkout(['delivery_slot_id' => DeliverySlot::query()->where('starts_at', '18:00')->value('id')]))->assertCreated()->json('data');
        $this->patchJson("/api/v1/admin/orders/{$phone['id']}", [...$payload, 'delivery_slot_id' => $phone['slot']['id'], 'discount' => 1000, 'payment_method_id' => $other])->assertOk()
            ->assertJsonPath('data.discount', 1000)->assertJsonPath('data.payment_method.id', $other);
        $pending = $this->getJson("/api/v1/admin/orders/{$phone['id']}")->json('data.payments');
        $this->postJson("/api/v1/admin/orders/{$phone['id']}/payments/".collect($pending)->firstWhere('status', 'pending')['id'].'/receive')->assertOk()->assertJsonPath('data.payment_status', 'paid');
        $this->patchJson("/api/v1/admin/orders/{$phone['id']}", [...$payload, 'delivery_slot_id' => $phone['slot']['id'], 'discount' => 0])->assertUnprocessable()->assertJsonValidationErrors('discount');
    }

    public function test_the_customer_and_their_comment_stay_as_the_site_took_them(): void
    {
        $number = $this->postJson('/api/v1/store/orders', $this->checkout(['comment' => 'Без лилий']))->assertCreated()->json('data.number');
        $site = Order::query()->where('number', $number)->value('id');
        $this->actingAsStaff(...self::ALL);
        $payload = collect($this->checkout(['comment' => 'Без лилий']))->except('items')->all();

        foreach ([['customer' => ['name' => 'Kamran']], ['customer' => ['phone' => '+994509998877']], ['comment' => 'С лилиями']] as $change) {
            $field = array_key_first(Arr::dot($change));
            $this->patchJson("/api/v1/admin/orders/{$site}", array_replace_recursive($payload, $change))->assertUnprocessable()->assertJsonValidationErrors($field);
        }
        // The rest of it still changes; the staff note is the team's own.
        $this->patchJson("/api/v1/admin/orders/{$site}", [...$payload, 'address' => 'Yeni ünvan', 'staff_note' => 'Позвонить'])->assertOk()
            ->assertJsonPath('data.customer.name', 'Aysel')->assertJsonPath('data.comment', 'Без лилий')->assertJsonPath('data.address', 'Yeni ünvan');

        // Taken by phone: staff typed it, staff correct it.
        $phone = $this->postJson('/api/v1/admin/orders', $this->checkout(['delivery_slot_id' => DeliverySlot::query()->where('starts_at', '18:00')->value('id')]))->assertCreated()->json('data');
        $this->patchJson("/api/v1/admin/orders/{$phone['id']}", [...$payload, 'delivery_slot_id' => $phone['slot']['id'], 'customer' => ['name' => 'Kamran', 'phone' => '+994509998877'], 'comment' => 'С лилиями'])->assertOk()
            ->assertJsonPath('data.customer.name', 'Kamran')->assertJsonPath('data.comment', 'С лилиями');
    }

    public function test_the_board_moves_orders_and_cash_is_received(): void
    {
        $this->actingAsStaff(...self::ALL);
        $order = $this->postJson('/api/v1/admin/orders', $this->checkout())->json('data');

        $this->postJson("/api/v1/admin/orders/{$order['id']}/status", ['status' => 'ready'])->assertOk()->assertJsonPath('data.status', 'ready');
        $this->postJson("/api/v1/admin/orders/{$order['id']}/status", ['status' => 'cancelled'])->assertUnprocessable()->assertJsonValidationErrors('reason');
        $this->postJson("/api/v1/admin/orders/{$order['id']}/status", ['status' => 'cancelled', 'reason' => 'Клиент передумал'])->assertOk()
            ->assertJsonPath('data.cancel_reason', 'Клиент передумал')
            ->assertJsonPath('data.payment_status', 'cancelled')
            ->assertJsonPath('data.payments.0.status', 'cancelled');
        // Brought back: a new cash payment awaits.
        $back = $this->postJson("/api/v1/admin/orders/{$order['id']}/status", ['status' => 'new'])->assertOk()
            ->assertJsonPath('data.cancel_reason', null)
            ->assertJsonPath('data.payment_status', 'pending')
            ->json('data.payments');
        $pending = collect($back)->firstWhere('status', 'pending');

        $this->postJson("/api/v1/admin/orders/{$order['id']}/status", ['status' => 'delivered'])->assertOk()->assertJsonPath('data.status', 'delivered');
        // Not through another order's address.
        $other = $this->postJson('/api/v1/admin/orders', $this->checkout())->assertCreated()->json('data.id');
        $this->postJson("/api/v1/admin/orders/{$other}/payments/{$pending['id']}/receive")->assertNotFound();
        $this->postJson("/api/v1/admin/orders/{$order['id']}/payments/{$pending['id']}/receive")->assertOk()
            ->assertJsonPath('data.payment_status', 'paid')
            ->assertJsonPath('data.payments.1.status', 'paid');
        $this->postJson("/api/v1/admin/orders/{$order['id']}/payments/{$pending['id']}/receive")->assertUnprocessable();

        // The order's story is in the activity log, with the cash received.
        $this->actingAsSuperAdmin();
        $this->getJson("/api/v1/admin/activity?filter[subject_type]=order&filter[subject_id]={$order['id']}")->assertOk()
            ->assertJsonPath('data.0.description', 'payment_received')
            ->assertJsonPath('data.0.subject_name', '#'.$order['number']);
    }

    public function test_each_status_allows_its_own_moves(): void
    {
        $this->actingAsStaff(...self::ALL);
        $id = $this->postJson('/api/v1/admin/orders', $this->checkout())->json('data.id');
        $move = fn (string $status, array $more = []) => $this->postJson("/api/v1/admin/orders/{$id}/status", ['status' => $status, ...$more]);

        // Forward by any number of steps; a delivered one goes back only to "ready" and is not cancelled.
        $move('delivered')->assertOk()->assertJsonPath('data.status', 'delivered');
        $move('confirmed')->assertUnprocessable()->assertJsonValidationErrors('status');
        $move('cancelled', ['reason' => 'x'])->assertUnprocessable()->assertJsonValidationErrors('status');
        $move('ready')->assertOk()->assertJsonPath('data.delivered_at', null);
        $move('new')->assertOk();
        $move('assembling')->assertUnprocessable()->assertJsonValidationErrors('status');

        // A cancelled one is only restored: not changed, no money taken for it.
        $move('cancelled', ['reason' => 'x'])->assertOk();
        $this->patchJson("/api/v1/admin/orders/{$id}", $this->checkout(['comment' => 'x']))->assertUnprocessable()->assertJsonValidationErrors('status');
        $this->assertSame(0, Order::find($id)->payments()->where('status', 'pending')->count());
        $move('confirmed')->assertOk()->assertJsonPath('data.payment_status', 'pending');

        // Money taken: not cancelled (no refunds yet), and the total cannot fall below it.
        $payment = Order::find($id)->payments()->where('status', 'pending')->value('id');
        $this->postJson("/api/v1/admin/orders/{$id}/payments/{$payment}/receive")->assertOk();
        $move('cancelled', ['reason' => 'x'])->assertUnprocessable()->assertJsonValidationErrors('status');
        $this->patchJson("/api/v1/admin/orders/{$id}", $this->checkout(['items' => [['product_id' => $this->chocolate->id]]]))->assertUnprocessable()->assertJsonValidationErrors('items');
        $this->patchJson("/api/v1/admin/orders/{$id}", [...collect($this->checkout())->except('items')->all(), 'discount' => 5000])
            ->assertUnprocessable()->assertJsonValidationErrors('discount');
    }

    public function test_what_may_change_follows_the_status(): void
    {
        $this->actingAsStaff(...self::ALL);
        $id = $this->postJson('/api/v1/admin/orders', $this->checkout())->json('data.id');
        $this->postJson("/api/v1/admin/orders/{$id}/status", ['status' => 'ready'])->assertOk();

        // Made: the lines and the discount stay (the same lines sent back are fine); who, where and when may change.
        $this->patchJson("/api/v1/admin/orders/{$id}", $this->checkout(['items' => [['product_id' => $this->bouquet->id, 'quantity' => 2]]]))
            ->assertUnprocessable()->assertJsonValidationErrors('items');
        $this->patchJson("/api/v1/admin/orders/{$id}", [...$this->checkout(), 'discount' => 500])->assertUnprocessable()->assertJsonValidationErrors('discount');
        $this->patchJson("/api/v1/admin/orders/{$id}", $this->checkout(['address' => 'Yeni ünvan']))->assertOk()->assertJsonPath('data.address', 'Yeni ünvan');

        // Delivered: only the notes and the team.
        $this->postJson("/api/v1/admin/orders/{$id}/status", ['status' => 'delivered'])->assertOk();
        $this->patchJson("/api/v1/admin/orders/{$id}", $this->checkout(['address' => 'Başqa ünvan']))->assertUnprocessable()->assertJsonValidationErrors('address');
        $this->patchJson("/api/v1/admin/orders/{$id}", $this->checkout(['delivery_slot_id' => DeliverySlot::query()->where('id', '!=', $this->morning->id)->value('id')]))
            ->assertUnprocessable()->assertJsonValidationErrors('delivery_date');
        $this->patchJson("/api/v1/admin/orders/{$id}", [...$this->checkout(['address' => 'Yeni ünvan']), 'staff_note' => 'Оставили у соседей'])
            ->assertOk()->assertJsonPath('data.staff_note', 'Оставили у соседей');
    }

    public function test_an_edit_keeps_what_was_agreed_whatever_the_catalogue_says_now(): void
    {
        $this->actingAsStaff(...self::ALL);
        $order = $this->postJson('/api/v1/admin/orders', $this->checkout())->json('data');
        $this->zone->update(['price' => 2000, 'is_active' => false]);
        $this->morning->update(['weekdays' => [1]]);
        $this->bouquet->delete();

        // The same delivery and lines: nothing re-checked, nothing re-priced.
        $this->patchJson("/api/v1/admin/orders/{$order['id']}", [...collect($this->checkout(['delivery_zone_id' => $this->zone->id]))->except('items')->all(), 'staff_note' => 'x'])
            ->assertOk()->assertJsonPath('data.total', $order['total'])->assertJsonPath('data.slot.id', $this->morning->id);
        $this->postJson('/api/v1/admin/orders/quote', ['order_id' => $order['id'], 'fulfilment' => 'delivery', 'delivery_zone_id' => $this->zone->id,
            'delivery_date' => self::DAY, 'delivery_slot_id' => $this->morning->id])
            ->assertOk()->assertJsonPath('data.lines', null)->assertJsonPath('data.total', $order['total']);
    }

    public function test_moving_orders_is_its_own_permission(): void
    {
        $this->actingAsStaff(...self::ALL);
        $order = $this->postJson('/api/v1/admin/orders', $this->checkout())->json('data');

        // A florist or courier: moves it and takes the cash, does not change it.
        $this->actingAsStaff(Permission::OrdersView, Permission::OrdersStatus);
        $this->postJson("/api/v1/admin/orders/{$order['id']}/status", ['status' => 'ready'])->assertOk();
        $this->postJson("/api/v1/admin/orders/{$order['id']}/payments/{$order['payments'][0]['id']}/receive")->assertOk();
        $this->patchJson("/api/v1/admin/orders/{$order['id']}", $this->checkout())->assertForbidden();

        // Changing it does not move it.
        $this->actingAsStaff(Permission::OrdersView, Permission::OrdersUpdate);
        $this->postJson("/api/v1/admin/orders/{$order['id']}/status", ['status' => 'delivered'])->assertForbidden();
    }

    public function test_the_list_board_and_summary(): void
    {
        $this->actingAsStaff(...self::ALL);
        $first = $this->postJson('/api/v1/admin/orders', $this->checkout())->json('data');
        $this->postJson('/api/v1/admin/orders', $this->checkout(['customer' => ['name' => 'Rauf', 'phone' => '+994709998877'], 'delivery_slot_id' => DeliverySlot::query()->where('starts_at', '18:00')->value('id')]))->assertCreated();
        $this->postJson('/api/v1/admin/orders', $this->checkout(['delivery_date' => '2026-12-05']))->assertCreated();

        $this->getJson('/api/v1/admin/orders?filter[date]='.self::DAY.'&sort=slot&per_page=500')->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.slot.from', '10:00')
            ->assertJsonPath('data.1.slot.from', '18:00')
            ->assertJsonPath('data.1.slot_price', 300);
        $this->getJson('/api/v1/admin/orders?filter[search]=9998877')->assertJsonCount(1, 'data')->assertJsonPath('data.0.customer.name', 'Rauf');
        $this->getJson('/api/v1/admin/orders?filter[search]='.$first['number'])->assertJsonPath('data.0.id', $first['id']);
        $this->getJson('/api/v1/admin/orders?filter[status]=new,confirmed')->assertJsonCount(3, 'data');

        $this->travelTo(CarbonImmutable::parse(self::DAY.' 06:30:00', 'UTC')); // 10:30 in Baku: the morning order is late.
        $this->getJson('/api/v1/admin/orders/summary?date='.self::DAY)->assertOk()
            ->assertJsonPath('data.counts.new', 2)
            ->assertJsonPath('data.revenue', 9000 + 8500 + 500 + 300)
            ->assertJsonPath('data.new_waiting', 3)
            ->assertJsonCount(1, 'data.late')
            ->assertJsonPath('data.late.0.id', $first['id'])
            ->assertJsonPath('data.next.0.slot.from', '18:00');
    }

    public function test_the_order_form_gets_its_choices_without_other_permissions(): void
    {
        $this->actingAsStaff(Permission::OrdersView);

        $this->getJson('/api/v1/admin/orders/options?date='.self::DAY.'&zone_id='.$this->zone->id)->assertOk()
            ->assertJsonPath('data.zones.0.name.az', 'Mərkəz')
            ->assertJsonPath('data.day.slots.0.from', '10:00')
            ->assertJsonPath('data.payment_methods.0.gateway', 'cash');
        $this->getJson('/api/v1/admin/orders/products?search=gül')->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.price', 10400)
            ->assertJsonPath('data.0.constructor.stem_options.1.stem_price', 600);
        $this->getJson('/api/v1/admin/orders/products')->assertJsonPath('data.2.type', 'addon');
    }

    public function test_orders_need_permission(): void
    {
        $this->actingAsStaff(Permission::OrdersView);

        $this->getJson('/api/v1/admin/orders')->assertOk();
        $this->postJson('/api/v1/admin/orders', $this->checkout())->assertForbidden();
        $this->assertSame(1, PaymentMethod::query()->count());
    }

    public function test_the_site_neither_shows_nor_sells_what_is_not_on_it(): void
    {
        $hidden = Product::create(['type' => 'bouquet', 'name' => ['az' => 'Gizli'], 'category_id' => $this->bouquet->category_id, 'price' => 100, 'is_active' => false]);
        $wholesale = Product::create(['type' => 'bouquet', 'name' => ['az' => 'Topdan'], 'category_id' => $this->bouquet->category_id, 'price' => 100, 'audience' => 'partners']);
        $gone = Product::create(['type' => 'bouquet', 'name' => ['az' => 'Silinib'], 'category_id' => $this->bouquet->category_id, 'price' => 100]);
        $gone->delete();

        foreach ([$hidden, $wholesale, $gone] as $product) {
            $slug = $product->getTranslation('slug', 'az');
            $this->getJson("/api/v1/store/products/{$slug}?locale=az")->assertNotFound();
            $this->getJson("/api/v1/store/products/{$slug}/similar?locale=az")->assertNotFound();
            $this->getJson("/api/v1/store/products/cart?ids={$product->id}&locale=az")->assertOk()->assertJsonCount(0, 'data');
            $this->postJson('/api/v1/store/orders', $this->checkout(['items' => [['product_id' => $product->id]]]))->assertJsonValidationErrors('items.0.product_id');
        }
        $this->getJson('/api/v1/store/products?locale=az')->assertOk()
            ->assertJsonMissing(['id' => $hidden->id])->assertJsonMissing(['id' => $wholesale->id])->assertJsonMissing(['id' => $gone->id]);
        $this->assertSame(0, Order::query()->count());
    }

    public function test_the_site_takes_no_staff_fields_from_a_customer(): void
    {
        $partner = Partner::create(['name' => 'Opt', 'type' => 'shop', 'status' => 'active']);
        $staff = User::factory()->create();

        $number = $this->postJson('/api/v1/store/orders', $this->checkout([
            'status' => 'delivered', 'payment_status' => 'paid', 'discount' => 8000, 'discount_percent' => 90, 'partner_id' => $partner->id,
            'source' => 'staff', 'staff_note' => 'VIP', 'florist_id' => $staff->id, 'courier_id' => $staff->id, 'total' => 1, 'notify' => false,
            'customer_id' => 1, 'public_token' => 'AAAAAAAAAA', 'number' => 1,
        ]))->assertCreated()->json('data.number');

        $order = Order::query()->where('number', $number)->firstOrFail();
        $this->assertSame('new', $order->status->value);
        $this->assertSame('pending', $order->payment_status->value);
        $this->assertSame('site', $order->source->value);
        $this->assertNull($order->partner_id);
        $this->assertNull($order->florist_id);
        $this->assertNull($order->courier_id);
        $this->assertNull($order->staff_note);
        $this->assertSame(0, (int) $order->discount);
        $this->assertTrue($order->notify);
        $this->assertNotSame('AAAAAAAAAA', $order->public_token);
        $this->assertGreaterThan(1000, $order->number);
        $this->assertGreaterThan(1, $order->total);
    }
}
