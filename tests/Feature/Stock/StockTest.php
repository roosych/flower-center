<?php

namespace Tests\Feature\Stock;

use App\Enums\Permission;
use App\Models\Category;
use App\Models\FlowerColor;
use App\Models\Order;
use App\Models\Packaging;
use App\Models\Product;
use App\Models\StockItem;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class StockTest extends TestCase
{
    use RefreshDatabase;

    private const DAY = '2026-12-02';

    private StockItem $red60;

    private StockItem $white60;

    private StockItem $kraft;

    private StockItem $eucalyptus;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(CarbonImmutable::parse('2026-12-01 06:00:00', 'UTC'));

        $this->red60 = StockItem::create(['name' => 'Роза Freedom 60', 'kind' => 'flower', 'unit' => 'stem', 'min_quantity' => 20]);
        $this->white60 = StockItem::create(['name' => 'Роза Mondial 60', 'kind' => 'flower', 'unit' => 'stem']);
        $this->kraft = StockItem::create(['name' => 'Крафт', 'kind' => 'packaging', 'unit' => 'sheet']);
        $this->eucalyptus = StockItem::create(['name' => 'Эвкалипт', 'kind' => 'greenery', 'unit' => 'branch']);
    }

    private function receive(array $lines, array $extra = []): int
    {
        return $this->postJson('/api/v1/admin/stock/documents', [
            'type' => 'receipt', 'date' => '2026-12-01', 'source' => 'purchase', 'supplier' => 'Holland Flowers', 'lines' => $lines, ...$extra,
        ])->assertCreated()->json('data.id');
    }

    private function item(StockItem $item): array
    {
        return $this->getJson("/api/v1/admin/stock/items/{$item->id}")->assertOk()->json('data');
    }

    public function test_items_are_kept_and_hidden_once_used(): void
    {
        $this->actingAsStaff(Permission::StockView, Permission::StockManage);

        $id = $this->postJson('/api/v1/admin/stock/items', ['name' => 'Хризантема кустовая', 'kind' => 'flower', 'unit' => 'branch', 'sku' => 'CHR-1', 'cost' => 250])
            ->assertCreated()->assertJsonPath('data.on_hand', 0)->json('data.id');
        $this->postJson('/api/v1/admin/stock/items', ['name' => 'Дубль', 'kind' => 'flower', 'unit' => 'stem', 'sku' => 'CHR-1'])
            ->assertUnprocessable()->assertJsonValidationErrors('sku');
        $this->patchJson("/api/v1/admin/stock/items/{$id}", ['min_quantity' => 10])->assertOk()->assertJsonPath('data.low', true);

        $this->getJson('/api/v1/admin/stock/items?filter[search]=хриз')->assertOk()->assertJsonCount(1, 'data');
        $this->getJson('/api/v1/admin/stock/items?filter[low]=1')->assertOk()->assertJsonCount(2, 'data')->assertJsonPath('meta.low', 2);

        // Moved once: kept for its history, only hidden.
        $this->receive([['stock_item_id' => $id, 'quantity' => 5]]);
        $this->deleteJson("/api/v1/admin/stock/items/{$id}")->assertUnprocessable();
        $this->deleteJson("/api/v1/admin/stock/items/{$this->white60->id}")->assertNoContent();
    }

    public function test_receipts_write_offs_and_counts_move_the_quantity(): void
    {
        $this->actingAsStaff(Permission::StockView, Permission::StockManage);

        $receipt = $this->receive([
            ['stock_item_id' => $this->red60->id, 'quantity' => 100, 'cost' => 180],
            ['stock_item_id' => $this->kraft->id, 'quantity' => 30],
        ]);
        $this->assertSame(100, $this->item($this->red60)['on_hand']);
        $this->assertSame(180, $this->red60->fresh()->cost);
        $this->getJson("/api/v1/admin/stock/documents/{$receipt}")->assertOk()->assertJsonPath('data.total_cost', 18000)->assertJsonCount(2, 'data.lines');

        $this->postJson('/api/v1/admin/stock/documents', [
            'type' => 'write_off', 'date' => '2026-12-01', 'reason' => 'wilted', 'lines' => [['stock_item_id' => $this->red60->id, 'quantity' => 7]],
        ])->assertCreated();
        $this->assertSame(93, $this->item($this->red60)['on_hand']);

        // Found 90: the count moves −3 and remembers what the stock said.
        $count = $this->postJson('/api/v1/admin/stock/documents', [
            'type' => 'count', 'date' => '2026-12-01', 'lines' => [['stock_item_id' => $this->red60->id, 'quantity' => 90]],
        ])->assertCreated()->assertJsonPath('data.lines.0.expected', 93)->assertJsonPath('data.lines.0.difference', -3)->json('data.id');
        $this->assertSame(90, $this->item($this->red60)['on_hand']);

        $this->getJson("/api/v1/admin/stock/items/{$this->red60->id}/movements")->assertOk()
            ->assertJsonPath('data.0.quantity', -3)->assertJsonPath('data.0.balance', 90)
            ->assertJsonPath('data.2.quantity', 100)->assertJsonPath('data.2.balance', 100);

        // Undone: as if it never happened.
        $this->deleteJson("/api/v1/admin/stock/documents/{$count}")->assertNoContent();
        $this->assertSame(93, $this->item($this->red60)['on_hand']);
        $this->getJson('/api/v1/admin/stock/documents?filter[type]=receipt')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.quantity', 130);

        $this->postJson('/api/v1/admin/stock/documents', ['type' => 'write_off', 'date' => '2026-12-01', 'lines' => [['stock_item_id' => $this->red60->id, 'quantity' => 1]]])
            ->assertUnprocessable()->assertJsonValidationErrors('reason');
        $this->postJson('/api/v1/admin/stock/documents', ['type' => 'receipt', 'date' => '2026-12-01', 'source' => 'own', 'lines' => []])
            ->assertUnprocessable()->assertJsonValidationErrors('lines');
    }

    public function test_an_order_reserves_then_takes_and_gives_back_its_flowers(): void
    {
        $this->actingAsSuperAdmin();
        $this->receive([
            ['stock_item_id' => $this->red60->id, 'quantity' => 100],
            ['stock_item_id' => $this->white60->id, 'quantity' => 100],
            ['stock_item_id' => $this->kraft->id, 'quantity' => 10],
            ['stock_item_id' => $this->eucalyptus->id, 'quantity' => 10],
        ]);

        $category = Category::create(['name' => ['az' => 'Buketlər']]);
        $box = Packaging::create(['name' => ['az' => 'Kraft'], 'price' => 500, 'stock_item_id' => $this->kraft->id]);
        $roses = $this->postJson('/api/v1/admin/products', [
            'type' => 'constructor', 'name' => ['az' => 'Güllər'], 'category_id' => $category->id,
            'stems_min' => 5, 'stems_max' => 101, 'stems_default' => 25,
            'stem_options' => [['height' => 60, 'stem_price' => 400, 'stock_item_id' => $this->white60->id, 'is_default' => true]],
            'colors' => [['flower_color_id' => FlowerColor::idOf('ag')]],
            'packagings' => [['id' => $box->id, 'is_default' => true]],
            'components' => [['stock_item_id' => $this->eucalyptus->id, 'quantity' => 2]],
        ])->assertCreated()
            ->assertJsonPath('data.stem_options.0.stock_item_id', $this->white60->id)
            ->assertJsonPath('data.components.0.quantity', 2)
            ->json('data');

        $order = $this->postJson('/api/v1/admin/orders', [
            'source' => 'phone', 'customer' => ['name' => 'Aysel', 'phone' => '+994501234567'], 'fulfilment' => 'pickup', 'delivery_date' => self::DAY,
            'items' => [['product_id' => $roses['id'], 'stems' => 25, 'quantity' => 2]],
        ])->assertCreated()->json('data');

        // Waiting: reserved, still on the shelf.
        $this->assertSame([100, 50, 50], array_values(array_intersect_key($this->item($this->white60), array_flip(['on_hand', 'reserved', 'available']))));
        $this->assertSame([10, 4, 6], array_values(array_intersect_key($this->item($this->eucalyptus), array_flip(['on_hand', 'reserved', 'available']))));
        $this->assertSame(2, $this->item($this->kraft)['reserved']);
        $this->assertSame(0, $this->item($this->red60)['reserved']);

        // Made: written off.
        $this->postJson("/api/v1/admin/orders/{$order['id']}/status", ['status' => 'ready'])->assertOk();
        $this->assertSame([50, 0, 50], array_values(array_intersect_key($this->item($this->white60), array_flip(['on_hand', 'reserved', 'available']))));
        $this->assertSame(8, $this->item($this->kraft)['on_hand']);

        // A made order keeps its lines; moved back, it gives the flowers back and may be changed.
        $edit = [
            'customer' => ['name' => 'Aysel', 'phone' => '+994501234567'], 'fulfilment' => 'pickup', 'delivery_date' => self::DAY,
            'items' => [['product_id' => $roses['id'], 'stems' => 25, 'quantity' => 1]],
        ];
        $this->patchJson("/api/v1/admin/orders/{$order['id']}", $edit)->assertUnprocessable()->assertJsonValidationErrors('items');
        $this->postJson("/api/v1/admin/orders/{$order['id']}/status", ['status' => 'confirmed'])->assertOk();
        $this->assertSame(100, $this->item($this->white60)['on_hand']);
        $this->patchJson("/api/v1/admin/orders/{$order['id']}", $edit)->assertOk();
        $this->postJson("/api/v1/admin/orders/{$order['id']}/status", ['status' => 'ready'])->assertOk();
        $this->assertSame(75, $this->item($this->white60)['on_hand']);

        // Cancelled once made: asked what becomes of the flowers; put back, all of it returns.
        $this->postJson("/api/v1/admin/orders/{$order['id']}/status", ['status' => 'cancelled', 'reason' => 'Передумали'])
            ->assertUnprocessable()->assertJsonValidationErrors('stock');
        $this->postJson("/api/v1/admin/orders/{$order['id']}/status", ['status' => 'cancelled', 'reason' => 'Передумали', 'stock' => 'return'])->assertOk();
        $this->assertSame([100, 0], [$this->item($this->white60)['on_hand'], $this->item($this->white60)['reserved']]);
        $this->assertSame(10, $this->item($this->eucalyptus)['on_hand']);
        $this->getJson("/api/v1/admin/stock/items/{$this->white60->id}/movements")->assertOk()
            ->assertJsonPath('data.0.order.number', Order::query()->value('number'))->assertJsonPath('data.0.reason', 'order');

        // Restored as made, it takes fresh flowers; cancelled with them spent, they stay gone as a write-off.
        $this->postJson("/api/v1/admin/orders/{$order['id']}/status", ['status' => 'ready'])->assertOk()->assertJsonPath('data.has_stock', true);
        $this->assertSame(75, $this->item($this->white60)['on_hand']);
        $this->postJson("/api/v1/admin/orders/{$order['id']}/status", ['status' => 'cancelled', 'reason' => 'Завяли', 'stock' => 'write_off'])->assertOk();
        $this->assertSame([75, 0], [$this->item($this->white60)['on_hand'], $this->item($this->white60)['reserved']]);
        $this->getJson("/api/v1/admin/stock/items/{$this->white60->id}/movements")->assertOk()
            ->assertJsonPath('data.0.reason', 'write_off')->assertJsonPath('data.0.quantity', -25)->assertJsonPath('data.1.reason', 'order');
        // Restored again: the spent ones are not given back, new ones are reserved.
        $this->postJson("/api/v1/admin/orders/{$order['id']}/status", ['status' => 'confirmed'])->assertOk();
        $this->assertSame([75, 25], [$this->item($this->white60)['on_hand'], $this->item($this->white60)['reserved']]);

        // Used by a product: cannot be deleted.
        $this->deleteJson("/api/v1/admin/stock/items/{$this->eucalyptus->id}")->assertUnprocessable();
    }

    public function test_a_bouquet_takes_its_composition(): void
    {
        $this->actingAsSuperAdmin();
        $this->receive([['stock_item_id' => $this->red60->id, 'quantity' => 30]]);
        $category = Category::create(['name' => ['az' => 'Buketlər']]);
        $pack = Product::create(['type' => 'bouquet', 'name' => ['az' => 'Güllər 25'], 'category_id' => $category->id, 'price' => 9000]);
        $this->patchJson("/api/v1/admin/products/{$pack->id}", ['components' => [['stock_item_id' => $this->red60->id, 'quantity' => 25]]])->assertOk();

        $this->postJson('/api/v1/admin/orders', [
            'source' => 'phone', 'customer' => ['name' => 'Aysel', 'phone' => '+994501234567'], 'fulfilment' => 'pickup', 'delivery_date' => self::DAY,
            'items' => [['product_id' => $pack->id, 'quantity' => 2]],
        ])->assertCreated();

        // 50 wanted, 30 there: the order is taken anyway, the shortage shows below zero and as low.
        $this->assertSame([30, 50, -20, true], array_values(array_intersect_key($this->item($this->red60), array_flip(['on_hand', 'reserved', 'available', 'low']))));
        $this->getJson('/api/v1/admin/stock/options')->assertOk()->assertJsonFragment(['id' => $this->red60->id, 'available' => -20]);

        // The order form warns: one more pack wants 25, nothing is left.
        $this->postJson('/api/v1/admin/orders/quote', ['fulfilment' => 'pickup', 'delivery_date' => self::DAY, 'items' => [['product_id' => $pack->id]]])
            ->assertOk()->assertJsonPath('data.shortages.0', ['stock_item_id' => $this->red60->id, 'name' => 'Роза Freedom 60', 'unit' => 'stem', 'need' => 25, 'available' => -20]);
        // Editing that same order: its own reservation counts as its own.
        $this->postJson('/api/v1/admin/orders/quote', ['order_id' => Order::query()->value('id'), 'fulfilment' => 'pickup', 'delivery_date' => self::DAY, 'items' => [['product_id' => $pack->id]]])
            ->assertOk()->assertJsonPath('data.shortages', []);
    }

    public function test_a_height_takes_from_its_own_stock_item(): void
    {
        $this->actingAsSuperAdmin();
        $category = Category::create(['name' => ['az' => 'Buketlər']]);
        $this->postJson('/api/v1/admin/products', [
            'type' => 'constructor', 'name' => ['az' => 'Güllər'], 'category_id' => $category->id, 'stems_min' => 5, 'stems_max' => 101, 'stems_default' => 25,
            'stem_options' => [['height' => 60, 'stem_price' => 400, 'stock_item_id' => $this->red60->id, 'is_default' => true], ['height' => 70, 'stem_price' => 500, 'stock_item_id' => 999999]],
        ])->assertUnprocessable()->assertJsonValidationErrors('stem_options.1.stock_item_id');

        // A stock item a height takes from is in use.
        $this->postJson('/api/v1/admin/products', [
            'type' => 'constructor', 'name' => ['az' => 'Güllər'], 'category_id' => $category->id, 'stems_min' => 5, 'stems_max' => 101, 'stems_default' => 25,
            'stem_options' => [['height' => 60, 'stem_price' => 400, 'stock_item_id' => $this->red60->id, 'is_default' => true]],
        ])->assertCreated();
        $this->deleteJson("/api/v1/admin/stock/items/{$this->red60->id}")->assertUnprocessable();
    }

    public function test_stock_needs_permission(): void
    {
        $this->actingAsStaff(Permission::StockView);
        $this->getJson('/api/v1/admin/stock/items')->assertOk();
        $this->postJson('/api/v1/admin/stock/items', ['name' => 'X', 'kind' => 'flower', 'unit' => 'stem'])->assertForbidden();
        $this->postJson('/api/v1/admin/stock/documents', ['type' => 'receipt'])->assertForbidden();

        $this->actingAsStaff(Permission::OrdersView);
        $this->getJson('/api/v1/admin/stock/items')->assertForbidden();
        $this->getJson('/api/v1/admin/stock/options')->assertOk();
    }

    public function test_the_summary_counts_active_items_by_kind_and_the_low_ones(): void
    {
        $this->actingAsStaff(Permission::StockView);
        StockItem::create(['name' => 'Köhnə', 'kind' => 'flower', 'unit' => 'stem', 'is_active' => false]);

        $data = $this->getJson('/api/v1/admin/stock/summary')->assertOk()->json('data');
        $counts = collect($data['kinds'])->pluck('count', 'kind')->all();
        $this->assertSame(2, $counts['flower']);
        $this->assertSame(1, $counts['packaging']);
        $this->assertSame(1, $counts['greenery']);
        // Freedom 60 has none and should have 20.
        $this->assertSame(1, $data['low']);
    }
}
