<?php

namespace Tests\Feature\Reports;

use App\Enums\Permission;
use App\Enums\StockMovementReason;
use App\Models\Order;
use App\Models\Partner;
use App\Models\PaymentMethod;
use App\Models\StockItem;
use App\Support\Stock\StockLedger;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class ReportTest extends TestCase
{
    use RefreshDatabase;

    private PaymentMethod $cash;

    protected function setUp(): void
    {
        parent::setUp();
        // 10 December, 10:00 in Baku.
        $this->travelTo(CarbonImmutable::parse('2026-12-10 06:00:00', 'UTC'));
        $this->cash = PaymentMethod::query()->firstOrFail();
    }

    private function order(array $attributes = [], array $lines = []): Order
    {
        $order = Order::create([
            'status' => 'delivered', 'source' => 'phone', 'customer_name' => 'Aysel', 'customer_phone' => '+994501234567',
            'fulfilment' => 'delivery', 'zone_name' => ['az' => 'Mərkəz', 'ru' => 'Центр'], 'delivery_date' => '2026-12-05',
            'items_total' => 10000, 'delivery_price' => 500, 'total' => 10500, 'payment_method_id' => $this->cash->id,
            ...$attributes,
        ]);
        foreach ($lines as $line) {
            DB::table('order_items')->insert([
                'order_id' => $order->id, 'type' => 'bouquet', 'name' => json_encode(['az' => 'Zəriflik', 'ru' => 'Нежность']),
                'quantity' => 1, 'base_price' => 10000, 'unit_price' => 10000, 'total' => 10000, ...$line,
            ]);
        }

        return $order;
    }

    public function test_it_needs_the_permission(): void
    {
        $this->actingAsStaff(Permission::OrdersView);
        $this->getJson('/api/v1/admin/reports/sales')->assertForbidden();

        $this->actingAsStaff(Permission::ReportsView);
        $this->getJson('/api/v1/admin/reports/sales')->assertOk()->assertJsonPath('meta.from', '2026-12-01')->assertJsonPath('meta.to', '2026-12-10');
        $this->getJson('/api/v1/admin/reports/nope')->assertNotFound();
        $this->getJson('/api/v1/admin/reports/sales?from=2025-01-01&to=2026-12-01')->assertUnprocessable()->assertJsonValidationErrors('to');
        $this->getJson('/api/v1/admin/reports/sales?from=2026-12-05&to=2026-12-01')->assertUnprocessable();
    }

    public function test_sales_count_by_delivery_day_with_cancelled_aside(): void
    {
        $this->actingAsStaff(Permission::ReportsView);
        $partner = Partner::create(['name' => 'Gül Evi', 'type' => 'shop', 'status' => 'active']);
        $this->order();
        $this->order(['status' => 'confirmed', 'source' => 'site', 'delivery_date' => '2026-12-06', 'total' => 5000]);
        $this->order(['partner_id' => $partner->id, 'fulfilment' => 'pickup', 'zone_name' => null, 'delivery_price' => 0, 'total' => 30000]);
        $this->order(['status' => 'cancelled', 'cancel_reason' => 'Передумал', 'total' => 7000]);
        // Outside the period.
        $this->order(['delivery_date' => '2026-11-30']);

        $data = $this->getJson('/api/v1/admin/reports/sales?from=2026-12-01&to=2026-12-07')->assertOk()->json('data');

        $this->assertSame(3, $data['summary']['orders']);
        $this->assertSame(45500, $data['summary']['revenue']);
        $this->assertSame(15166, $data['summary']['average']);
        $this->assertSame(['orders' => 2, 'revenue' => 40500], $data['summary']['delivered']);
        $this->assertSame(['orders' => 1, 'revenue' => 7000], $data['summary']['cancelled']);
        $this->assertCount(7, $data['days']);
        $this->assertSame(['date' => '2026-12-05', 'orders' => 2, 'revenue' => 40500, 'cancelled' => 1], $data['days'][4]);
        $this->assertSame([['key' => 'wholesale', 'name' => null, 'orders' => 1, 'revenue' => 30000], ['key' => 'retail', 'name' => null, 'orders' => 2, 'revenue' => 15500]], $data['kinds']);
        $this->assertSame(['pickup', 30000], [$data['zones'][0]['key'], $data['zones'][0]['revenue']]);
        $this->assertSame(['az' => 'Mərkəz', 'ru' => 'Центр'], $data['zones'][1]['name']);
        $this->assertSame([['reason' => 'Передумал', 'orders' => 1, 'revenue' => 7000]], $data['cancel_reasons']);
    }

    public function test_products_sum_quantities_and_discounts(): void
    {
        $this->actingAsStaff(Permission::ReportsView);
        $this->order(lines: [['quantity' => 2, 'unit_price' => 9000, 'sale_percent' => 10, 'total' => 18000], ['type' => 'addon', 'name' => json_encode(['az' => 'Şokolad']), 'base_price' => 1200, 'unit_price' => 1200, 'total' => 1200]]);
        $this->order(lines: [['quantity' => 1]]);
        $this->order(['status' => 'cancelled'], [['quantity' => 5]]);

        $data = $this->getJson('/api/v1/admin/reports/products?from=2026-12-01&to=2026-12-10')->assertOk()->json('data');

        $this->assertSame(['products' => 2, 'quantity' => 4, 'revenue' => 29200, 'discount' => 2000], $data['summary']);
        $this->assertSame(['type' => 'bouquet', 'quantity' => 3, 'orders' => 2, 'revenue' => 28000, 'discount' => 2000, 'on_sale' => 2],
            array_intersect_key($data['items'][0], array_flip(['type', 'quantity', 'orders', 'revenue', 'discount', 'on_sale'])));
    }

    public function test_stock_shows_the_period_from_start_to_end(): void
    {
        $this->actingAsStaff(Permission::ReportsView);
        $ledger = app(StockLedger::class);
        $rose = StockItem::create(['name' => 'Роза 60', 'kind' => 'flower', 'unit' => 'stem']);
        StockItem::create(['name' => 'Не двигалась', 'kind' => 'flower', 'unit' => 'stem']);
        $order = $this->order();

        $this->travelTo(CarbonImmutable::parse('2026-11-30 10:00:00', 'UTC'));
        $ledger->post($rose->id, 100, StockMovementReason::Receipt);
        // 1 December, 01:00 in Baku is still 30 November in UTC: it belongs to December.
        $this->travelTo(CarbonImmutable::parse('2026-11-30 21:00:00', 'UTC'));
        $ledger->post($rose->id, 50, StockMovementReason::Receipt);
        $ledger->post($rose->id, -30, StockMovementReason::Order, ['order_id' => $order->id]);
        $ledger->post($rose->id, 5, StockMovementReason::Order, ['order_id' => $order->id]);
        $ledger->post($rose->id, -10, StockMovementReason::WriteOff);
        $ledger->post($rose->id, -2, StockMovementReason::Count);
        $this->travelTo(CarbonImmutable::parse('2026-12-10 06:00:00', 'UTC'));
        $ledger->post($rose->id, 999, StockMovementReason::Receipt);

        $items = $this->getJson('/api/v1/admin/reports/stock?from=2026-12-01&to=2026-12-09')->assertOk()->json('data.items');

        $this->assertCount(1, $items);
        $this->assertSame(['opening' => 100, 'receipt' => 50, 'orders' => 25, 'write_off' => 10, 'count' => -2, 'closing' => 113],
            array_intersect_key($items[0], array_flip(['opening', 'receipt', 'orders', 'write_off', 'count', 'closing'])));
    }

    public function test_money_counts_partner_payments_once_by_their_day(): void
    {
        $staff = $this->actingAsStaff(Permission::ReportsView);
        $partner = Partner::create(['name' => 'Gül Evi', 'type' => 'shop', 'status' => 'active']);
        $order = $this->order();
        $order->payments()->create(['payment_method_id' => $this->cash->id, 'gateway' => 'cash', 'amount' => 10500, 'status' => 'paid',
            'paid_at' => '2026-12-05 08:00:00', 'received_by' => $staff->id]);
        $order->payments()->create(['payment_method_id' => $this->cash->id, 'gateway' => 'cash', 'amount' => 999, 'status' => 'pending']);
        $partnerPayment = $partner->payments()->create(['payment_method_id' => $this->cash->id, 'amount' => 30000, 'paid_on' => '2026-12-03', 'received_by' => $staff->id]);
        // Its share over an order, written today: not counted again.
        $order->payments()->create(['partner_payment_id' => $partnerPayment->id, 'payment_method_id' => $this->cash->id, 'gateway' => 'cash',
            'amount' => 30000, 'status' => 'paid', 'paid_at' => now()]);

        $data = $this->getJson('/api/v1/admin/reports/money?from=2026-12-01&to=2026-12-10')->assertOk()->json('data');

        $this->assertSame(['total' => 40500, 'orders' => 10500, 'partners' => 30000, 'count' => 2], $data['summary']);
        $this->assertSame(30000, $data['days'][2]['partners']);
        $this->assertSame(10500, $data['days'][4]['orders']);
        $this->assertSame([['id' => $staff->id, 'name' => $staff->name, 'amount' => 40500, 'count' => 2]], $data['people']);
    }

    public function test_it_downloads_a_spreadsheet(): void
    {
        $this->actingAsStaff(Permission::ReportsView);
        $this->order(lines: [['quantity' => 2, 'base_price' => 4990, 'unit_price' => 4990, 'total' => 9980]]);

        $response = $this->get('/api/v1/admin/reports/products?from=2026-12-01&to=2026-12-10&format=csv', ['Accept-Language' => 'ru'])->assertOk();

        $this->assertStringContainsString('attachment; filename=', $response->headers->get('Content-Disposition'));
        $csv = $response->streamedContent();
        $this->assertStringStartsWith("\xEF\xBB\xBF", $csv);
        $this->assertStringContainsString('Нежность;Букет;2;1;99,80;0,00;0', $csv);
    }
}
