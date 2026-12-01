<?php

namespace Tests\Feature\Catalog;

use App\Models\Category;
use App\Models\DeliverySlot;
use App\Models\Order;
use App\Models\Packaging;
use App\Models\Product;
use App\Models\ProductStemOption;
use App\Models\StockItem;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

class MixedBouquetTest extends TestCase
{
    use RefreshDatabase;

    private const DAY = '2026-12-02';

    private Category $byStem;

    private Product $rose;

    private Product $chrysanthemum;

    private Product $tulip;

    private ProductStemOption $rose60;

    private ProductStemOption $rose80;

    private ProductStemOption $chrysanthemum70;

    private Packaging $kraft;

    private StockItem $roseStock;

    private StockItem $chrysanthemumStock;

    private StockItem $kraftStock;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(CarbonImmutable::parse('2026-12-01 06:00:00', 'UTC'));

        $this->roseStock = StockItem::create(['name' => 'Роза 60', 'kind' => 'flower', 'unit' => 'stem']);
        $this->chrysanthemumStock = StockItem::create(['name' => 'Хризантема 70', 'kind' => 'flower', 'unit' => 'stem']);
        $this->kraftStock = StockItem::create(['name' => 'Крафт', 'kind' => 'packaging', 'unit' => 'sheet']);

        // Flowers by the stem, one of them in a subcategory; tulips elsewhere, not offered in the mix.
        $this->byStem = Category::create(['name' => ['az' => 'Ədədlə', 'ru' => 'Поштучно']]);
        $sub = Category::create(['name' => ['az' => 'Xrizantemlər'], 'parent_id' => $this->byStem->id]);
        $other = Category::create(['name' => ['az' => 'Lalələr']]);

        $this->rose = $this->flower('Qırmızı qızılgül', $this->byStem);
        $this->rose60 = $this->rose->stemOptions()->create(['height' => 60, 'stem_price' => 400, 'is_default' => true, 'stock_item_id' => $this->roseStock->id]);
        $this->rose80 = $this->rose->stemOptions()->create(['height' => 80, 'stem_price' => 700, 'is_active' => false]);
        $this->chrysanthemum = $this->flower('Ağ xrizantem', $sub, ['sale_percent' => 10]);
        $this->chrysanthemum70 = $this->chrysanthemum->stemOptions()->create(['height' => 70, 'stem_price' => 300, 'is_default' => true, 'stock_item_id' => $this->chrysanthemumStock->id]);
        $this->tulip = $this->flower('Lalə', $other);
        $this->tulip->stemOptions()->create(['height' => 40, 'stem_price' => 100, 'is_default' => true]);

        $this->kraft = Packaging::create(['name' => ['az' => 'Kraft', 'ru' => 'Крафт'], 'price' => 500, 'stock_item_id' => $this->kraftStock->id]);
    }

    private function flower(string $name, Category $category, array $extra = []): Product
    {
        return Product::create(['type' => 'constructor', 'name' => ['az' => $name], 'category_id' => $category->id, 'stems_min' => 1, 'stems_max' => 101, 'stems_default' => 1, ...$extra]);
    }

    private function mix(array $extra = []): Product
    {
        $this->actingAsSuperAdmin();
        $id = $this->postJson('/api/v1/admin/products', [
            'type' => 'mix', 'name' => ['az' => 'Buketini yığ', 'ru' => 'Соберите букет'], 'category_id' => $this->byStem->id,
            'stems_min' => 5, 'stems_max' => 51, 'mix_categories' => [$this->byStem->id],
            'packagings' => [['id' => $this->kraft->id, 'is_default' => true]],
            ...$extra,
        ])->assertCreated()->json('data.id');

        return Product::find($id);
    }

    private function order(Product $mix, array $item, string $url = '/api/v1/store/orders'): TestResponse
    {
        // The site takes a pickup only for a time it offers.
        $slot = DeliverySlot::query()->firstOrCreate(['starts_at' => '10:00', 'ends_at' => '12:00'], ['weekdays' => [1, 2, 3, 4, 5, 6, 7]]);

        return $this->postJson($url, [
            'customer' => ['name' => 'Aysel', 'phone' => '+994501234567'], 'fulfilment' => 'pickup', 'delivery_date' => self::DAY,
            'delivery_slot_id' => $slot->id, 'items' => [['product_id' => $mix->id, ...$item]], 'locale' => 'ru',
            ...($url === '/api/v1/store/orders' ? [] : ['source' => 'phone']),
        ]);
    }

    public function test_the_mixed_bouquet_is_one_for_the_site_and_starts_from_its_cheapest(): void
    {
        $this->actingAsSuperAdmin();
        // No price or sale of its own.
        $this->postJson('/api/v1/admin/products', [
            'type' => 'mix', 'name' => ['az' => 'X'], 'category_id' => $this->byStem->id, 'price' => 1000, 'sale_percent' => 10,
            'stems_min' => 5, 'stems_max' => 51, 'mix_categories' => [$this->byStem->id],
        ])->assertJsonValidationErrors(['price', 'sale_percent']);

        $mix = $this->mix(['audience' => 'retail', 'mix_kinds_max' => 3]);
        $this->assertSame('retail', $mix->audience->value);
        $this->assertSame('MX-0001', $mix->sku);
        // 5 chrysanthemums × 3 ₼ + kraft 5 ₼ = 20 ₼; with their 10% off: 13.5 + 5 = 18.5 → 19 ₼.
        $this->assertSame(2000, $mix->base_price);
        $this->getJson("/api/v1/admin/products/{$mix->id}")->assertOk()
            ->assertJsonPath('data.mix_categories', [$this->byStem->id])
            ->assertJsonPath('data.mix_kinds_max', 3)
            ->assertJsonPath('data.quote.price', 1900)
            ->assertJsonPath('data.quote.sale_percent', 5);

        // One for the shop: neither a second, nor a copy, nor an old one back.
        $this->postJson('/api/v1/admin/products', [
            'type' => 'mix', 'name' => ['az' => 'İkinci'], 'category_id' => $this->byStem->id, 'stems_min' => 5, 'stems_max' => 51, 'mix_categories' => [$this->byStem->id],
        ])->assertJsonValidationErrors('type');
        $this->postJson("/api/v1/admin/products/{$mix->id}/copy")->assertJsonValidationErrors('type');
        // Not for partners.
        $this->patchJson("/api/v1/admin/products/{$mix->id}", ['audience' => 'partners'])->assertJsonValidationErrors('audience');
        // Nor in the daily price check: it has no price of its own.
        $this->assertNotContains($mix->id, collect($this->getJson('/api/v1/admin/prices')->json('data.products'))->pluck('id'));

        // A flower's price changed: what the mix starts from follows.
        $this->chrysanthemum70->update(['stem_price' => 200]);
        $this->chrysanthemum->refreshBasePrice();
        $this->assertSame(1500, $mix->fresh()->base_price);
    }

    public function test_the_site_shows_its_flowers_and_heights_on_sale(): void
    {
        $mix = $this->mix(['mix_kinds_max' => 4]);

        $page = $this->getJson('/api/v1/store/products/'.$mix->getTranslation('slug', 'ru').'?locale=ru')->assertOk()
            ->assertJsonPath('data.mix.stems', ['min' => 5, 'max' => 51])
            ->assertJsonPath('data.mix.kinds_max', 4)
            ->assertJsonPath('data.mix.packagings.0.name', 'Крафт')
            ->json();

        $flowers = collect($page['data']['mix']['flowers']);
        // From the category and its subcategory; the tulip is elsewhere.
        $this->assertEqualsCanonicalizing([$this->rose->id, $this->chrysanthemum->id], $flowers->pluck('id')->all());
        // Only heights on sale; a flower's own sale.
        $this->assertSame([60], collect($flowers->firstWhere('id', $this->rose->id)['stem_options'])->pluck('height')->all());
        $this->assertSame(10, $flowers->firstWhere('id', $this->chrysanthemum->id)['sale_percent']);

        // The cart reads its line in the page's language: the flowers' and heights' names by their ids.
        $cart = $this->getJson("/api/v1/store/products/cart?ids={$mix->id}&locale=ru")->assertOk()->json('data.0');
        $this->assertSame('Qırmızı qızılgül', $cart['flowers'][$this->rose->id]);
        $this->assertSame('60 см', $cart['flower_heights'][$this->rose60->id]);
        $this->assertSame('70 см', $cart['flower_heights'][$this->chrysanthemum70->id]);
        // The way in: the catalog's "Build a bouquet", and a flower by the stem that is in it; the tulip is not.
        $path = '/ru/product/'.$mix->getTranslation('slug', 'ru');
        $this->getJson('/api/v1/store/site?locale=ru')->assertJsonPath('data.mix.path', $path);
        $this->getJson('/api/v1/store/products/'.$this->rose->getTranslation('slug', 'az').'?locale=az')->assertJsonPath('data.constructor.mix_path', '/az/product/'.$mix->getTranslation('slug', 'az'));
        $this->getJson('/api/v1/store/products/'.$this->tulip->getTranslation('slug', 'az').'?locale=az')->assertJsonPath('data.constructor.mix_path', null);

        // A tile's "+" does not put it in the cart: it is put together on its page.
        $this->assertNull(collect($this->getJson('/api/v1/store/products?locale=ru')->json('data'))->firstWhere('id', $mix->id)['stems']);
    }

    public function test_an_order_prices_each_flower_and_keeps_what_the_florist_puts_together(): void
    {
        $mix = $this->mix();

        $number = $this->order($mix, [
            'flowers' => [
                ['product_id' => $this->rose->id, 'stem_option_id' => $this->rose60->id, 'stems' => 5],
                ['product_id' => $this->chrysanthemum->id, 'stems' => 4],
                // The same rose again: one row.
                ['product_id' => $this->rose->id, 'stem_option_id' => $this->rose60->id, 'stems' => 2],
            ],
        ])->assertCreated()->json('data.number');

        // 7 roses × 4 ₼ = 28 ₼, 4 chrysanthemums × 3 ₼ = 12 ₼ −10% = 10.8 ₼, kraft 5 ₼: 45 ₼ → 43.8 → 44 ₼.
        $order = Order::query()->where('number', $number)->first();
        $item = $order->items()->first();
        $this->assertSame([4500, 2, 4400], [$item->base_price, $item->sale_percent, $item->unit_price]);
        $this->assertEquals([
            'flowers' => [
                ['product_id' => $this->rose->id, 'stem_option_id' => $this->rose60->id, 'stems' => 7],
                ['product_id' => $this->chrysanthemum->id, 'stem_option_id' => $this->chrysanthemum70->id, 'stems' => 4],
            ],
            'packaging_id' => $this->kraft->id,
        ], $item->choice);
        $this->assertSame(11, $item->details['stems']);
        $this->assertSame(['az' => 'Qırmızı qızılgül'], $item->details['flowers'][0]['name']);
        $this->assertSame(10, $item->details['flowers'][1]['sale_percent']);
        $this->assertSame('Крафт', $item->details['packaging']['ru']);

        // The stock: each flower at its height, and the wrapping.
        $this->actingAsSuperAdmin();
        foreach ([[$this->roseStock, 7], [$this->chrysanthemumStock, 4], [$this->kraftStock, 1]] as [$stock, $count]) {
            $this->getJson("/api/v1/admin/stock/items/{$stock->id}")->assertJsonPath('data.reserved', $count);
        }

        // The invoice lists the flowers.
        $this->getJson("/api/v1/admin/orders/{$order->id}/invoice?locale=ru")->assertOk()
            ->assertJsonPath('data.lines.0.details', 'Qırmızı qızılgül 60 см × 7, Ağ xrizantem 70 см × 4 · Крафт');
    }

    public function test_the_site_is_held_to_the_bouquets_rules_and_staff_may_go_beyond(): void
    {
        $mix = $this->mix(['mix_kinds_max' => 1]);

        // A flower from elsewhere.
        $this->order($mix, ['flowers' => [['product_id' => $this->tulip->id, 'stems' => 7]]])
            ->assertJsonValidationErrors('items.0.flowers.0.product_id');
        // Two kinds where one is allowed.
        $this->order($mix, ['flowers' => [['product_id' => $this->rose->id, 'stems' => 3], ['product_id' => $this->chrysanthemum->id, 'stems' => 3]]])
            ->assertJsonValidationErrors('items.0.flowers');
        // Too few stems in all, and none at all.
        $this->order($mix, ['flowers' => [['product_id' => $this->rose->id, 'stems' => 3]]])->assertJsonValidationErrors('items.0.flowers');
        $this->order($mix, [])->assertJsonValidationErrors('items.0.flowers');
        // A height off sale.
        $this->order($mix, ['flowers' => [['product_id' => $this->rose->id, 'stem_option_id' => $this->rose80->id, 'stems' => 5]]])
            ->assertJsonValidationErrors('items.0.flowers.0.stem_option_id');

        // Staff taking it by phone may.
        $this->actingAsSuperAdmin();
        $this->order($mix, ['flowers' => [
            ['product_id' => $this->rose->id, 'stem_option_id' => $this->rose80->id, 'stems' => 5],
            ['product_id' => $this->tulip->id, 'stems' => 2],
        ]], '/api/v1/admin/orders')->assertCreated()
            // 5 × 7 ₼ + 2 × 1 ₼ + 5 ₼.
            ->assertJsonPath('data.items_total', 4200);
    }

    public function test_the_form_sees_which_flowers_categories_would_offer(): void
    {
        $this->actingAsSuperAdmin();

        $this->getJson('/api/v1/admin/products/mix-flowers?categories='.$this->byStem->id)
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.stem_price', 400)
            ->assertJsonPath('data.1.sale_percent', 10);
        $this->getJson('/api/v1/admin/products/mix-flowers')->assertOk()->assertJsonCount(0, 'data');
    }
}
