<?php

namespace Tests\Feature\Catalog;

use App\Models\Category;
use App\Models\FlowerColor;
use App\Models\Product;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/** Articles, copies, and a flower by the stem: its heights with their own prices and availability. */
class ProductVariantsTest extends TestCase
{
    use RefreshDatabase;

    private Category $category;

    protected function setUp(): void
    {
        parent::setUp();
        $this->category = Category::create(['name' => ['az' => 'Xrizantemalar']]);
    }

    private function chrysanthemum(array $extra = []): array
    {
        return $this->postJson('/api/v1/admin/products', [
            'type' => 'constructor', 'name' => ['az' => 'Ağ xrizantema', 'ru' => 'Хризантема белая'], 'category_id' => $this->category->id,
            'stems_min' => 1, 'stems_max' => 101, 'stems_default' => 10,
            // 70 cm is not there now.
            'stem_options' => [['height' => 50, 'stem_price' => 500, 'is_default' => true], ['height' => 70, 'stem_price' => 600, 'is_active' => false]],
            'colors' => [['flower_color_id' => FlowerColor::idOf('ag')]],
            ...$extra,
        ])->assertCreated()->json('data');
    }

    public function test_every_product_gets_an_article(): void
    {
        $this->actingAsSuperAdmin();
        Product::create(['type' => 'bouquet', 'name' => ['az' => 'X'], 'category_id' => $this->category->id, 'price' => 100, 'sku' => 'BQ-0007']);

        $id = $this->postJson('/api/v1/admin/products', ['type' => 'bouquet', 'name' => ['az' => 'Zəriflik'], 'category_id' => $this->category->id, 'price' => 8900])
            ->assertCreated()->assertJsonPath('data.sku', 'BQ-0008')->json('data.id');
        $this->postJson('/api/v1/admin/products', ['type' => 'addon', 'name' => ['az' => 'Şokolad'], 'price' => 900, 'sku' => 'RS-1'])
            ->assertCreated()->assertJsonPath('data.sku', 'RS-1');
        $this->postJson('/api/v1/admin/products', ['type' => 'addon', 'name' => ['az' => 'Kart'], 'price' => 300])->assertJsonPath('data.sku', 'AD-0001');

        // Changed, not cleared; unique.
        $this->patchJson("/api/v1/admin/products/{$id}", ['sku' => ''])->assertJsonValidationErrors('sku');
        $this->patchJson("/api/v1/admin/products/{$id}", ['sku' => 'RS-1'])->assertJsonValidationErrors('sku');
        $this->patchJson("/api/v1/admin/products/{$id}", ['sku' => 'ZR-25'])->assertOk()->assertJsonPath('data.sku', 'ZR-25');
    }

    public function test_a_height_has_its_price_and_what_is_off_is_not_sold_online(): void
    {
        $this->actingAsSuperAdmin();
        $p = $this->chrysanthemum();
        [$h50, $h70] = array_column($p['stem_options'], 'id');

        // Staff may still sell a height that is off (found in the back room).
        $order = fn (array $item) => ['fulfilment' => 'pickup', 'delivery_date' => now()->addDay()->toDateString(), 'items' => [['product_id' => $p['id'], 'stems' => 10, ...$item]]];
        $this->postJson('/api/v1/admin/orders/quote', $order(['stem_option_id' => $h50]))->assertJsonPath('data.lines.0.unit_price', 5000);
        $this->postJson('/api/v1/admin/orders/quote', $order(['stem_option_id' => $h70]))->assertJsonPath('data.lines.0.unit_price', 6000);
        $this->getJson('/api/v1/admin/orders/products?ids='.$p['id'])->assertJsonPath('data.0.constructor.stem_options.1.is_active', false);

        // The site offers only what is on, and the colour the flower is.
        $this->getJson('/api/v1/store/products/ag-xrizantema?locale=az')->assertOk()
            ->assertJsonPath('data.constructor.stem_options.*.height', [50])
            ->assertJsonPath('data.colors.*.code', ['ag']);

        // The default must stay on, and something must be.
        $this->patchJson("/api/v1/admin/products/{$p['id']}", ['stem_options' => [['height' => 50, 'stem_price' => 500, 'is_default' => true, 'is_active' => false]]])
            ->assertJsonValidationErrors('stem_options.0.is_active');
        $this->patchJson("/api/v1/admin/products/{$p['id']}", ['stem_options' => [['height' => 50, 'stem_price' => 500, 'is_active' => false]]])
            ->assertJsonValidationErrors('stem_options');
    }

    public function test_a_copy_has_everything_but_its_address_and_article(): void
    {
        Storage::fake('public');
        $this->actingAsSuperAdmin();
        $p = $this->chrysanthemum();
        $this->postJson("/api/v1/admin/products/{$p['id']}/photos", ['image' => UploadedFile::fake()->image('a.jpg', 800, 1000)])->assertOk();
        $this->postJson("/api/v1/admin/products/{$p['id']}/photos", ['image' => UploadedFile::fake()->image('b.jpg', 800, 1000)])->assertOk();

        $copy = $this->postJson("/api/v1/admin/products/{$p['id']}/copy")->assertCreated()
            ->assertJsonPath('data.name.ru', 'Хризантема белая (копия)')->assertJsonPath('data.is_active', false)
            ->assertJsonPath('data.sku', 'KN-0002')->assertJsonPath('data.stem_options.1.is_active', false)
            ->assertJsonPath('data.colors.0.flower_color_id', FlowerColor::idOf('ag'))
            ->assertJsonCount(2, 'data.photos')->json('data');
        $this->assertNotSame($p['slug']['az'], $copy['slug']['az']);
    }
}
