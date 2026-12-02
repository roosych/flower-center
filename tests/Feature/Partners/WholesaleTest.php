<?php

namespace Tests\Feature\Partners;

use App\Actions\Orders\PriceOrder;
use App\Enums\Permission;
use App\Models\Category;
use App\Models\Order;
use App\Models\Partner;
use App\Models\PaymentMethod;
use App\Models\PriceGroup;
use App\Models\Product;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Validation\ValidationException;
use Tests\TestCase;

class WholesaleTest extends TestCase
{
    use RefreshDatabase;

    private const DAY = '2026-12-02';

    private Product $pack;

    private Product $onSale;

    private Product $siteOnly;

    private Partner $partner;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(CarbonImmutable::parse('2026-12-01 06:00:00', 'UTC'));

        $category = Category::create(['name' => ['az' => 'Paçkada güllər']]);
        // 120 ₼ a pack of 50 roses; partners from 2 packs, by 2.
        $this->pack = Product::create(['type' => 'bouquet', 'name' => ['az' => 'Güllər 50 əd.'], 'category_id' => $category->id, 'price' => 12000,
            'audience' => 'partners', 'partner_min_qty' => 2, 'partner_qty_step' => 2]);
        // 15% off for everyone: better than a 10% group.
        $this->onSale = Product::create(['type' => 'bouquet', 'name' => ['az' => 'Xrizantema 50 əd.'], 'category_id' => $category->id, 'price' => 8000, 'sale_percent' => 15]);
        $this->siteOnly = Product::create(['type' => 'bouquet', 'name' => ['az' => 'Buket'], 'category_id' => $category->id, 'price' => 5000, 'audience' => 'retail']);

        $group = PriceGroup::create(['name' => 'Opt 10%', 'discount_percent' => 10, 'is_default' => true]);
        $this->partner = Partner::create(['name' => 'Gül Evi', 'type' => 'shop', 'status' => 'active', 'price_group_id' => $group->id, 'credit_limit' => 50000, 'payment_days' => 7]);
        $this->partner->users()->create(['name' => 'Rauf', 'phone' => '+994501112233', 'role' => 'owner']);
    }

    private function order(array $items, array $extra = []): array
    {
        return ['partner_id' => $this->partner->id, 'fulfilment' => 'pickup', 'delivery_date' => self::DAY, 'items' => $items, ...$extra];
    }

    public function test_a_partner_pays_its_group_price_or_the_sale_whichever_is_lower(): void
    {
        $this->actingAsStaff(Permission::OrdersView, Permission::OrdersCreate);

        $quote = $this->postJson('/api/v1/admin/orders/quote', $this->order([
            ['product_id' => $this->pack->id, 'quantity' => 4],
            ['product_id' => $this->onSale->id, 'quantity' => 1],
        ]))->assertOk();
        $quote->assertJsonPath('data.lines.0.unit_price', 10800)->assertJsonPath('data.lines.0.discount_source', 'partner')->assertJsonPath('data.lines.0.sale_percent', 10)
            ->assertJsonPath('data.lines.1.unit_price', 6800)->assertJsonPath('data.lines.1.discount_source', 'sale')
            ->assertJsonPath('data.total', 4 * 10800 + 6800)
            ->assertJsonPath('data.partner.discount_percent', 10)->assertJsonPath('data.partner.over_limit', false);

        // A product for the site only is not sold wholesale; a pack for partners is not sold on the site.
        $this->postJson('/api/v1/admin/orders/quote', $this->order([['product_id' => $this->siteOnly->id]]))->assertJsonValidationErrors('items.0.product_id');
        $this->getJson('/api/v1/store/products?locale=az')->assertOk()->assertJsonMissing(['id' => $this->pack->id]);

        // Placed: the partner is the customer, no storefront customer is made.
        $order = $this->postJson('/api/v1/admin/orders', $this->order([['product_id' => $this->pack->id, 'quantity' => 4]]))->assertCreated()
            ->assertJsonPath('data.partner.name', 'Gül Evi')->assertJsonPath('data.customer.phone', '+994501112233')->json('data');
        $this->assertNull(Order::find($order['id'])->customer_id);
        // A wholesale order has no customer's page: its link opens nothing.
        $this->getJson('/api/v1/store/orders/'.Order::find($order['id'])->public_token)->assertNotFound();
        $this->getJson('/api/v1/admin/orders?filter[kind]=wholesale')->assertJsonCount(1, 'data');
        $this->getJson('/api/v1/admin/orders?filter[kind]=retail')->assertJsonCount(0, 'data');

        // Pending and blocked partners get no wholesale order.
        $this->partner->update(['status' => 'blocked']);
        $this->postJson('/api/v1/admin/orders/quote', $this->order([['product_id' => $this->pack->id, 'quantity' => 2]]))->assertJsonValidationErrors('partner_id');
    }

    public function test_the_partner_itself_keeps_the_minimum_and_step(): void
    {
        $price = app(PriceOrder::class);
        try {
            $price->handle($this->order([['product_id' => $this->pack->id, 'quantity' => 3]]), staff: false);
            $this->fail('3 packs passed');
        } catch (ValidationException $e) {
            $this->assertArrayHasKey('items.0.quantity', $e->errors());
        }
        $this->assertSame(21600, $price->handle($this->order([['product_id' => $this->pack->id, 'quantity' => 2]]), staff: false)['total']);
    }

    public function test_debt_comes_with_delivery_and_money_is_spread_over_orders(): void
    {
        $this->actingAsStaff(Permission::OrdersView, Permission::OrdersCreate, Permission::OrdersUpdate, Permission::OrdersStatus, Permission::PartnersView, Permission::PartnersPayments);

        $first = $this->postJson('/api/v1/admin/orders', $this->order([['product_id' => $this->pack->id, 'quantity' => 2]]))->json('data.id'); // 216 ₼
        $second = $this->postJson('/api/v1/admin/orders', $this->order([['product_id' => $this->pack->id, 'quantity' => 2]], ['delivery_date' => '2026-12-03']))->json('data.id');

        // Over the 500 ₼ limit with a third: a warning for staff.
        $this->postJson('/api/v1/admin/orders/quote', $this->order([['product_id' => $this->pack->id, 'quantity' => 2]]))
            ->assertJsonPath('data.partner.open', 43200)->assertJsonPath('data.partner.after', 64800)->assertJsonPath('data.partner.over_limit', true);

        $this->postJson("/api/v1/admin/orders/{$first}/status", ['status' => 'delivered'])->assertOk()->assertJsonPath('data.due_on', '2026-12-08');
        $this->getJson("/api/v1/admin/partners/{$this->partner->id}")->assertJsonPath('data.balance.owed', 21600)->assertJsonPath('data.balance.open', 21600)
            ->assertJsonPath('data.balance.available', 50000 - 43200);

        // 300 ₼ brought: the delivered order is paid, 84 ₼ goes to the next.
        $cash = PaymentMethod::query()->first();
        $this->postJson("/api/v1/admin/partners/{$this->partner->id}/payments", ['amount' => 50000, 'payment_method_id' => $cash->id, 'paid_on' => '2026-12-01'])
            ->assertJsonValidationErrors('amount');
        $this->postJson("/api/v1/admin/partners/{$this->partner->id}/payments", ['amount' => 30000, 'payment_method_id' => $cash->id, 'paid_on' => '2026-12-01'])
            ->assertOk()->assertJsonPath('data.balance.owed', 0)->assertJsonPath('data.balance.open', 21600 - 8400);
        $this->assertSame('paid', Order::find($first)->payment_status->value);
        $second = Order::with('payments')->find($second);
        $this->assertSame(8400, $second->paidAmount());
        $this->assertSame(13200, $second->payments->firstWhere('status.value', 'pending')->amount);

        $account = $this->getJson("/api/v1/admin/partners/{$this->partner->id}/account")->assertOk()
            ->assertJsonCount(1, 'data.orders')->assertJsonPath('data.payments.0.orders.1.amount', 8400);

        // Not through another partner's address.
        $stranger = Partner::create(['name' => 'Başqa', 'type' => 'shop', 'status' => 'active']);
        $this->deleteJson("/api/v1/admin/partners/{$stranger->id}/payments/{$account->json('data.payments.0.id')}")->assertNotFound();
        $this->assertSame('paid', Order::find($first)->payment_status->value);

        // Taken by mistake: undone, both orders await their money again.
        $this->deleteJson("/api/v1/admin/partners/{$this->partner->id}/payments/{$account->json('data.payments.0.id')}")
            ->assertOk()->assertJsonPath('data.balance.owed', 21600)->assertJsonPath('data.balance.open', 21600);
        $this->assertSame('pending', Order::find($first)->payment_status->value);

        // Past its day, the delivered order is overdue.
        $this->travelTo(CarbonImmutable::parse('2026-12-09 06:00:00', 'UTC'));
        $this->getJson("/api/v1/admin/partners/{$this->partner->id}")->assertJsonPath('data.balance.overdue', 21600);
        $this->getJson('/api/v1/admin/partners?filter[debt]=overdue')->assertJsonCount(1, 'data');
        $this->getJson('/api/v1/admin/orders?filter[overdue]=1')->assertJsonCount(1, 'data')->assertJsonPath('data.0.overdue', true);
    }

    public function test_the_card_shows_what_the_partner_buys_and_its_history(): void
    {
        $this->actingAsStaff(Permission::OrdersView, Permission::OrdersCreate, Permission::PartnersView, Permission::PartnersManage, Permission::PartnersPayments);

        $this->postJson('/api/v1/admin/orders', $this->order([['product_id' => $this->pack->id, 'quantity' => 2]]))->assertCreated();
        $this->postJson('/api/v1/admin/orders', $this->order([['product_id' => $this->pack->id, 'quantity' => 2]], ['delivery_date' => '2027-01-05']))->assertCreated();
        $this->getJson("/api/v1/admin/partners/{$this->partner->id}")->assertOk()
            ->assertJsonPath('data.stats.orders_count', 2)
            ->assertJsonPath('data.stats.month_total', 2 * 21600)
            ->assertJsonPath('data.stats.last_order_on', '2027-01-05');

        $this->patchJson("/api/v1/admin/partners/{$this->partner->id}", [
            'name' => 'Gül Evi MMC', 'type' => 'shop', 'price_group_id' => $this->partner->price_group_id, 'credit_limit' => 50000, 'payment_days' => 7,
            'owner' => ['name' => 'Rauf', 'phone' => '+994501112233', 'locale' => 'az'],
        ])->assertOk();
        $this->postJson("/api/v1/admin/partners/{$this->partner->id}/block", ['reason' => 'Borc'])->assertOk();
        $token = $this->partner->owner->createToken('iPhone', expiresAt: now()->addDays(90));
        $this->deleteJson("/api/v1/admin/partners/{$this->partner->id}/devices/{$token->accessToken->id}")->assertNoContent();

        $history = $this->getJson("/api/v1/admin/partners/{$this->partner->id}/history")->assertOk()->json('data');
        $this->assertSame('device_signed_out', $history[0]['description']);
        $this->assertSame('iPhone', $history[0]['properties']['device']);
        $this->assertSame('blocked', $history[1]['changes']['attributes']['status']);
        $this->assertContains('Gül Evi MMC', array_column(array_column(array_column($history, 'changes'), 'attributes'), 'name'));
        // Another partner's entries are not mixed in.
        Partner::create(['name' => 'Başqa', 'type' => 'shop', 'status' => 'active']);
        $this->getJson("/api/v1/admin/partners/{$this->partner->id}/history")->assertJsonCount(count($history), 'data');
    }

    public function test_a_delivery_note_prints_in_either_language(): void
    {
        $this->actingAsStaff(Permission::OrdersView, Permission::OrdersCreate, Permission::SettingsManage);
        $this->partner->update(['voen' => '1234567890']);
        $this->patchJson('/api/v1/admin/settings', ['shop' => ['legal_name' => 'Cicek MMC', 'voen' => '9876543210', 'bank' => 'Kapital Bank, AZ00 0000']])->assertOk();
        $this->patchJson('/api/v1/admin/settings', ['shop' => ['voen' => '12']])->assertJsonValidationErrors('shop.voen');

        $id = $this->postJson('/api/v1/admin/orders', $this->order([['product_id' => $this->pack->id, 'quantity' => 2]]))->json('data.id');

        $this->getJson("/api/v1/admin/orders/{$id}/invoice")->assertOk()
            ->assertJsonPath('data.locale', 'az')
            ->assertJsonPath('data.labels.seller', 'Satıcı')
            ->assertJsonPath('data.seller.name', 'Cicek MMC')->assertJsonPath('data.seller.voen', '9876543210')
            ->assertJsonPath('data.buyer.name', 'Gül Evi')->assertJsonPath('data.buyer.voen', '1234567890')
            ->assertJsonPath('data.lines.0.name', 'Güllər 50 əd.')->assertJsonPath('data.lines.0.quantity', 2)->assertJsonPath('data.lines.0.unit_price', 10800)
            ->assertJsonPath('data.total', 21600)->assertJsonPath('data.due', 21600);
        $this->getJson("/api/v1/admin/orders/{$id}/invoice?locale=ru")->assertJsonPath('data.title', 'Накладная № '.Order::find($id)->number);

        $this->actingAsStaff(Permission::PartnersView);
        $this->getJson("/api/v1/admin/orders/{$id}/invoice")->assertForbidden();
    }

    public function test_the_statement_runs_the_balance_through_deliveries_and_payments(): void
    {
        $this->actingAsStaff(Permission::OrdersView, Permission::OrdersCreate, Permission::OrdersStatus, Permission::PartnersView, Permission::PartnersPayments);
        $cash = PaymentMethod::query()->first();
        $first = $this->postJson('/api/v1/admin/orders', $this->order([['product_id' => $this->pack->id, 'quantity' => 2]]))->json('data.id'); // 216 ₼
        $second = $this->postJson('/api/v1/admin/orders', $this->order([['product_id' => $this->pack->id, 'quantity' => 2]], ['delivery_date' => '2026-12-03']))->json('data.id');

        // 1 December: the first delivered, 300 ₼ brought (84 ₼ of it ahead, on the second).
        $this->postJson("/api/v1/admin/orders/{$first}/status", ['status' => 'delivered'])->assertOk();
        $this->postJson("/api/v1/admin/partners/{$this->partner->id}/payments", ['amount' => 30000, 'payment_method_id' => $cash->id, 'paid_on' => '2026-12-01', 'note' => 'köçürmə'])->assertOk();
        // 3 December: the second delivered.
        $this->travelTo(CarbonImmutable::parse('2026-12-03 08:00:00', 'UTC'));
        $this->postJson("/api/v1/admin/orders/{$second}/status", ['status' => 'delivered'])->assertOk();

        $all = $this->getJson("/api/v1/admin/partners/{$this->partner->id}/statement?from=2026-12-01&to=2026-12-31&locale=ru")->assertOk();
        $all->assertJsonPath('data.opening', 0)->assertJsonCount(3, 'data.rows')
            ->assertJsonPath('data.rows.0.debit', 21600)->assertJsonPath('data.rows.0.balance', 21600)
            ->assertJsonPath('data.rows.1.credit', 30000)->assertJsonPath('data.rows.1.balance', -8400)
            ->assertJsonPath('data.rows.2.balance', 13200)
            ->assertJsonPath('data.debit', 43200)->assertJsonPath('data.credit', 30000)->assertJsonPath('data.closing', 13200);
        $this->assertStringContainsString('132,00 ₼', $all->json('data.result'));
        $this->assertStringContainsString('köçürmə', $all->json('data.rows.1.text'));
        // What it owes at the end is what the account says.
        $this->getJson("/api/v1/admin/partners/{$this->partner->id}")->assertJsonPath('data.balance.owed', 13200);

        // From the 2nd: the 1st is the opening balance — paid ahead.
        $this->getJson("/api/v1/admin/partners/{$this->partner->id}/statement?from=2026-12-02&to=2026-12-31")
            ->assertJsonPath('data.locale', 'az')->assertJsonPath('data.opening', -8400)->assertJsonCount(1, 'data.rows')->assertJsonPath('data.closing', 13200);
        $this->getJson("/api/v1/admin/partners/{$this->partner->id}/statement?from=2026-12-05&to=2026-12-01")->assertJsonValidationErrors('to');
    }

    public function test_price_groups(): void
    {
        $this->actingAsStaff(Permission::PartnersView, Permission::PartnersManage);

        $id = $this->postJson('/api/v1/admin/price-groups', ['name' => 'Opt 15%', 'discount_percent' => 15, 'is_default' => true])->assertCreated()->json('data.id');
        $this->assertFalse(PriceGroup::query()->where('name', 'Opt 10%')->first()->is_default);
        $this->postJson('/api/v1/admin/price-groups', ['name' => 'X', 'discount_percent' => 95])->assertJsonValidationErrors('discount_percent');

        // A new partner gets the default group.
        $this->postJson('/api/v1/admin/partners', ['name' => 'Bahar', 'type' => 'shop', 'owner' => ['name' => 'Elvin', 'phone' => '+994559998877']])
            ->assertCreated()->assertJsonPath('data.price_group.id', $id)->assertJsonPath('data.credit_limit', null);
        $this->deleteJson("/api/v1/admin/price-groups/{$id}")->assertJsonValidationErrors('price_group');
        $this->getJson('/api/v1/admin/price-groups')->assertOk()->assertJsonPath('data.1.partners_count', 1);
    }
}
