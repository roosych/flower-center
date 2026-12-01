<?php

namespace Tests\Feature\Catalog;

use App\Enums\Permission;
use App\Models\Category;
use App\Models\FlowerColor;
use App\Models\Packaging;
use App\Models\Product;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PriceCheckTest extends TestCase
{
    use RefreshDatabase;

    public function test_prices_are_checked_daily_and_changed_in_place(): void
    {
        $this->travelTo(CarbonImmutable::parse('2026-12-01 06:00:00', 'UTC'));
        $this->actingAsSuperAdmin();
        $category = Category::create(['name' => ['az' => 'Güllər']]);
        $bouquet = Product::create(['type' => 'bouquet', 'name' => ['az' => 'Zəriflik'], 'category_id' => $category->id, 'price' => 8500, 'is_active' => true]);
        $wrap = Packaging::create(['name' => ['az' => 'Kraft'], 'price' => 300]);
        $rose = $this->postJson('/api/v1/admin/products', [
            'type' => 'constructor', 'name' => ['az' => 'Qırmızı qızılgül', 'ru' => 'Роза красная'], 'category_id' => $category->id,
            'stems_min' => 1, 'stems_max' => 101, 'stems_default' => 10,
            'stem_options' => [['height' => 50, 'stem_price' => 500, 'is_default' => true], ['height' => 70, 'stem_price' => 600]],
            'colors' => [['flower_color_id' => FlowerColor::idOf('qirmizi')]],
            'packagings' => [['id' => $wrap->id, 'is_default' => true]],
        ])->assertCreated()->json('data');
        $this->assertSame(5300, Product::find($rose['id'])->base_price);

        // Not checked yet: the home page reminds.
        $this->getJson('/api/v1/admin/dashboard')->assertOk()->assertJsonPath('data.prices.checked_today', false)->assertJsonPath('data.prices.last', null);
        $list = $this->getJson('/api/v1/admin/prices')->assertOk()->json('data');
        $stems = collect($list['products'])->firstWhere('id', $rose['id'])['stems'];
        $this->assertSame([500, 600], array_column($stems, 'price'));
        $this->assertNull(collect($list['products'])->firstWhere('id', $rose['id'])['price']);

        // Changed in place: only what moved counts; the stem price and the wrapping move the rose's price.
        $this->postJson('/api/v1/admin/prices/check', ['prices' => [
            ['kind' => 'product', 'id' => $bouquet->id, 'price' => 8500],
            ['kind' => 'stem', 'id' => $stems[0]['id'], 'price' => 550],
            ['kind' => 'packaging', 'id' => $wrap->id, 'price' => 400],
        ]])->assertCreated()->assertJsonPath('data.checked_on', '2026-12-01')->assertJsonPath('data.changed', 2)
            ->assertJsonPath('data.changes.0.old', 500)->assertJsonPath('data.changes.0.new', 550)
            ->assertJsonPath('data.changes.0.name.ru', 'Роза красная, 50 см');
        $this->assertSame(5900, Product::find($rose['id'])->base_price);
        $this->getJson('/api/v1/admin/dashboard')->assertJsonPath('data.prices.checked_today', true);

        // A constructor has no price of its own; next day the reminder is back; "all right" is a check too.
        $this->postJson('/api/v1/admin/prices/check', ['prices' => [['kind' => 'product', 'id' => $rose['id'], 'price' => 1]]])->assertJsonValidationErrors('prices.0.id');
        $this->travelTo(CarbonImmutable::parse('2026-12-02 06:00:00', 'UTC'));
        $this->getJson('/api/v1/admin/dashboard')->assertJsonPath('data.prices.checked_today', false);
        $this->postJson('/api/v1/admin/prices/check', ['prices' => []])->assertCreated()->assertJsonPath('data.changed', 0);
        $this->getJson('/api/v1/admin/prices/checks')->assertOk()->assertJsonCount(2, 'data');
    }

    public function test_the_check_needs_permission_and_the_dashboard_shows_only_what_the_role_opens(): void
    {
        $this->actingAsStaff(Permission::ProductsView);
        $this->getJson('/api/v1/admin/prices')->assertOk();
        $this->postJson('/api/v1/admin/prices/check', ['prices' => []])->assertForbidden();
        $this->getJson('/api/v1/admin/dashboard')->assertOk()->assertJsonStructure(['data' => ['prices']])->assertJsonMissingPath('data.sales');

        $this->actingAsStaff(Permission::OrdersView);
        $this->getJson('/api/v1/admin/prices')->assertForbidden();
        $this->getJson('/api/v1/admin/dashboard')->assertOk()->assertJsonCount(14, 'data.sales.days')->assertJsonCount(7, 'data.ahead')->assertJsonMissingPath('data.prices');
    }
}
