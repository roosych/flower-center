<?php

namespace Tests\Feature\Customers;

use App\Enums\Permission;
use App\Models\Category;
use App\Models\Customer;
use App\Models\Product;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CustomerTest extends TestCase
{
    use RefreshDatabase;

    private Product $bouquet;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(CarbonImmutable::parse('2026-12-01 06:00:00', 'UTC'));
        $category = Category::create(['name' => ['az' => 'Buketlər']]);
        $this->bouquet = Product::create(['type' => 'bouquet', 'name' => ['az' => 'Zəriflik'], 'category_id' => $category->id, 'price' => 8500, 'is_active' => true]);
    }

    private function order(string $phone, string $name, string $day, array $extra = []): array
    {
        return $this->postJson('/api/v1/admin/orders', [
            'source' => 'phone', 'customer' => ['name' => $name, 'phone' => $phone], 'fulfilment' => 'pickup', 'delivery_date' => $day,
            'items' => [['product_id' => $this->bouquet->id]], ...$extra,
        ])->assertCreated()->json('data');
    }

    public function test_customers_gather_their_orders_and_money(): void
    {
        $this->actingAsSuperAdmin();
        $first = $this->order('+994501112233', 'Aysel', '2026-12-02');
        $this->order('+994501112233', 'Aysel', '2026-12-05');
        $this->order('+994507778899', 'Nigar', '2026-12-03');
        $this->postJson("/api/v1/admin/orders/{$first['id']}/status", ['status' => 'delivered'])->assertOk();
        $aysel = Customer::query()->where('phone', '+994501112233')->value('id');

        $this->getJson('/api/v1/admin/customers?sort=-orders_count')->assertOk()
            ->assertJsonPath('data.0.name', 'Aysel')
            ->assertJsonPath('data.0.stats', ['orders_count' => 2, 'spent' => 8500, 'first_order_on' => '2026-12-02', 'last_order_on' => '2026-12-05']);
        $this->getJson('/api/v1/admin/customers?filter[search]=7778')->assertJsonCount(1, 'data')->assertJsonPath('data.0.name', 'Nigar');
        $this->getJson('/api/v1/admin/customers?filter[orders]=repeat')->assertJsonCount(1, 'data');
        $this->getJson("/api/v1/admin/orders?filter[customer_id]={$aysel}")->assertJsonCount(2, 'data');

        // A warning and a language are kept; the order form finds them by phone.
        $this->patchJson("/api/v1/admin/customers/{$aysel}", ['alert' => 'Звонить после 18:00', 'locale' => 'ru', 'email' => ''])->assertOk()
            ->assertJsonPath('data.alert', 'Звонить после 18:00')->assertJsonPath('data.locale', 'ru')->assertJsonPath('data.email', null);
        $this->getJson('/api/v1/admin/customers?filter[alert]=1')->assertJsonCount(1, 'data');
        $this->getJson('/api/v1/admin/orders/customer?phone=%2B994501112233')->assertOk()
            ->assertJsonPath('data.alert', 'Звонить после 18:00')->assertJsonPath('data.orders_count', 2);
        $this->getJson('/api/v1/admin/orders/customer?phone=%2B994500000000')->assertOk()->assertJsonPath('data', null);
        $this->getJson("/api/v1/admin/customers/{$aysel}/history")->assertOk()->assertJsonPath('data.0.event', 'updated');

        // One customer per phone; one with orders stays.
        $this->patchJson("/api/v1/admin/customers/{$aysel}", ['phone' => '+994507778899'])->assertJsonValidationErrors('phone');
        $this->deleteJson("/api/v1/admin/customers/{$aysel}")->assertUnprocessable();
        $id = $this->postJson('/api/v1/admin/customers', ['name' => 'Leyla', 'phone' => '+994551234567'])->assertCreated()->json('data.id');
        $this->deleteJson("/api/v1/admin/customers/{$id}")->assertNoContent();
    }

    public function test_the_addresses_they_had_flowers_taken_to(): void
    {
        $this->actingAsSuperAdmin();
        $id = $this->postJson('/api/v1/admin/customers', ['name' => 'Aysel', 'phone' => '+994501112233'])->json('data.id');
        $this->getJson("/api/v1/admin/customers/{$id}")->assertOk()->assertJsonPath('meta.addresses', [])->assertJsonPath('data.stats.orders_count', 0);
    }

    public function test_a_storefront_order_sets_the_language(): void
    {
        $this->actingAsSuperAdmin();
        $this->order('+994501112233', 'Aysel', '2026-12-02', ['locale' => 'ru']);
        $this->order('+994501112233', 'Aysel', '2026-12-03', ['locale' => 'az']);
        $this->assertSame('ru', Customer::query()->value('locale'));
    }

    public function test_customers_need_permission(): void
    {
        $customer = Customer::create(['name' => 'Aysel', 'phone' => '+994501112233']);
        $this->actingAsStaff(Permission::OrdersView);
        $this->getJson('/api/v1/admin/customers')->assertForbidden();
        $this->getJson('/api/v1/admin/orders/customer?phone=%2B994501112233')->assertOk()->assertJsonPath('data.name', 'Aysel');

        $this->actingAsStaff(Permission::CustomersView);
        $this->getJson('/api/v1/admin/customers')->assertOk();
        $this->patchJson("/api/v1/admin/customers/{$customer->id}", ['note' => 'x'])->assertForbidden();
    }
}
