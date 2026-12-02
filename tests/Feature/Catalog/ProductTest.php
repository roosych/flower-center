<?php

namespace Tests\Feature\Catalog;

use App\Enums\Locale;
use App\Enums\Permission;
use App\Enums\TagType;
use App\Models\Attribute;
use App\Models\Category;
use App\Models\FlowerColor;
use App\Models\Packaging;
use App\Models\Product;
use App\Models\Tag;
use App\Support\Pricing;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class ProductTest extends TestCase
{
    use RefreshDatabase;

    private const ALL = [Permission::ProductsView, Permission::ProductsCreate, Permission::ProductsUpdate, Permission::ProductsDelete];

    private Category $roses;

    protected function setUp(): void
    {
        parent::setUp();
        $this->roses = Category::create(['name' => ['az' => 'Güllər', 'ru' => 'Розы']]);
    }

    public function test_products_need_permission(): void
    {
        $this->actingAsStaff(Permission::CategoriesView);

        $this->getJson('/api/v1/admin/products')->assertForbidden();
    }

    public function test_bouquet_with_categories_tags_attributes_and_sale(): void
    {
        $this->actingAsStaff(...self::ALL);
        $boxes = Category::create(['name' => ['az' => 'Qutuda']]);
        $birthday = Tag::create(['type' => TagType::Occasion, 'name' => ['az' => 'Ad günü']]);
        $style = Attribute::create(['name' => ['az' => 'Üslub'], 'code' => 'uslub', 'type' => 'multiselect']);
        $classic = $style->values()->create(['name' => ['az' => 'Klassik'], 'code' => 'klassik']);
        $height = Attribute::create(['name' => ['az' => 'Hündürlük'], 'code' => 'height', 'type' => 'number']);

        $this->postJson('/api/v1/admin/products', [
            'type' => 'bouquet',
            'name' => ['az' => 'Zəriflik', 'ru' => 'Нежность'],
            'category_id' => $this->roses->id,
            'categories' => [$boxes->id, $this->roses->id],
            'tags' => [$birthday->id],
            'price' => 12000,
            'sale_percent' => 15,
            'attributes' => [
                ['attribute_id' => $style->id, 'value_ids' => [$classic->id]],
                ['attribute_id' => $height->id, 'number' => 45],
            ],
        ])->assertCreated()
            ->assertJsonPath('data.slug', ['az' => 'zeriflik', 'ru' => 'nezhnost'])
            // The main category is not repeated among the further ones.
            ->assertJsonPath('data.categories', [$boxes->id])
            ->assertJsonPath('data.tags', [$birthday->id])
            ->assertJsonPath('data.attributes.0.value_ids', [$classic->id])
            ->assertJsonPath('data.attributes.1.number', 45)
            // 120 ₼ − 15% = 102 ₼.
            ->assertJsonPath('data.quote', ['base' => 12000, 'price' => 10200, 'sale_percent' => 15, 'discount_source' => 'sale', 'stems' => null])
            ->assertJsonPath('data.urls.ru', 'http://localhost:3000/ru/product/nezhnost');

        // A value of another attribute, a number for a list: refused.
        $this->postJson('/api/v1/admin/products', [
            'type' => 'bouquet', 'name' => ['az' => 'X'], 'category_id' => $this->roses->id, 'price' => 100,
            'attributes' => [['attribute_id' => $height->id, 'value_ids' => [$classic->id]]],
        ])->assertJsonValidationErrors('attributes.0.number');
    }

    public function test_sale_period_and_rounding(): void
    {
        $product = Product::create(['type' => 'bouquet', 'name' => ['az' => 'A'], 'category_id' => $this->roses->id, 'price' => 9590, 'sale_percent' => 10, 'sale_starts_on' => '2026-12-01', 'sale_ends_on' => '2026-12-10']);
        $pricing = app(Pricing::class);

        $this->assertSame(9590, $pricing->quote($product, [], new \DateTime('2026-11-30'))['price']);
        // 95.90 ₼ − 10% = 86.31 ₼ → 86 ₼.
        $this->assertSame(8600, $pricing->quote($product, [], new \DateTime('2026-12-10'))['price']);
        $this->assertSame(9590, $pricing->quote($product, [], new \DateTime('2026-12-11'))['price']);
    }

    public function test_a_sale_runs_by_the_shops_days_not_utc(): void
    {
        $this->actingAsSuperAdmin();
        $product = Product::create(['type' => 'bouquet', 'name' => ['az' => 'Gecə'], 'category_id' => $this->roses->id, 'price' => 10000, 'sale_percent' => 10, 'sale_starts_on' => '2026-12-01', 'sale_ends_on' => '2026-12-05']);
        $product->refreshBasePrice();
        $day = fn (string $date) => CarbonImmutable::parse($date, config('app.shop_timezone'));
        $order = fn (string $date) => $this->postJson('/api/v1/admin/orders/quote', ['fulfilment' => 'pickup', 'delivery_date' => $date, 'items' => [['product_id' => $product->id]]]);

        // An order for the sale's first and last day gets it (the shop's midnight is 20:00 UTC the day before).
        $this->assertTrue($product->saleIsOn($day('2026-12-01')));
        $order('2026-12-01')->assertJsonPath('data.lines.0.unit_price', 9000);
        $order('2026-12-05')->assertJsonPath('data.lines.0.unit_price', 9000);
        $order('2026-12-06')->assertJsonPath('data.lines.0.unit_price', 10000);

        // 01:00 in Baku on the 6th is still the 5th in UTC: the sale is over on the site, in the card and in SQL.
        $this->travelTo(CarbonImmutable::parse('2026-12-06 01:00', config('app.shop_timezone')));
        $this->assertFalse($product->saleIsOn());
        $this->getJson('/api/v1/store/products?locale=az&sale=1')->assertJsonCount(0, 'data');
        $this->getJson('/api/v1/store/products?locale=az')->assertJsonPath('data.0.price', 10000);
        // 01:00 in Baku on the 1st (the 30th in UTC): it has begun.
        $this->travelTo(CarbonImmutable::parse('2026-12-01 01:00', config('app.shop_timezone')));
        $this->assertTrue($product->saleIsOn());
        $this->getJson('/api/v1/store/products?locale=az&sale=1')->assertJsonPath('data.0.price', 9000);
    }

    public function test_constructor_price_from_options(): void
    {
        $this->actingAsStaff(...self::ALL);
        $ribbon = Packaging::create(['name' => ['az' => 'Lent'], 'price' => 0]);
        $korean = Packaging::create(['name' => ['az' => 'Koreya'], 'price' => 1200]);

        $response = $this->postJson('/api/v1/admin/products', [
            'type' => 'constructor',
            'name' => ['az' => 'Güllər', 'ru' => 'Розы'],
            'category_id' => $this->roses->id,
            'stems_min' => 5, 'stems_max' => 201, 'stems_default' => 51, 'stems_presets' => [101, 25, 51],
            'stem_options' => [
                ['height' => 40, 'stem_price' => 250],
                ['height' => 50, 'stem_price' => 300, 'is_default' => true],
            ],
            'colors' => [['flower_color_id' => FlowerColor::idOf('qirmizi')]],
            'packagings' => [['id' => $ribbon->id, 'is_default' => true], ['id' => $korean->id]],
        ])->assertCreated()
            ->assertJsonPath('data.stems_presets', [25, 51, 101])
            ->assertJsonPath('data.colors.0.color', '#C8102E')
            // 51 × 3 ₼ + ribbon.
            ->assertJsonPath('data.quote.base', 15300);

        $product = Product::find($response->json('data.id'));
        $this->assertSame(15300, $product->base_price);
        $option40 = $product->stemOptions->first()->id;
        $this->assertSame(25 * 250 + 1200, app(Pricing::class)->quote($product, ['stems' => 25, 'stem_option_id' => $option40, 'packaging_id' => $korean->id])['price']);

        // A pricier default wrapping changes the price lists sort by.
        $this->patchJson("/api/v1/admin/packagings/{$ribbon->id}", ['price' => 500])->assertOk();
        $this->assertSame(15800, $product->fresh()->base_price);

        // A constructor has no fixed price; presets within the range; one default.
        $this->postJson('/api/v1/admin/products', [
            'type' => 'constructor', 'name' => ['az' => 'B'], 'category_id' => $this->roses->id, 'price' => 100,
            'stems_min' => 5, 'stems_max' => 10, 'stems_default' => 20, 'stems_presets' => [3],
            'stem_options' => [['height' => 10, 'stem_price' => 1, 'is_default' => true], ['height' => 20, 'stem_price' => 1, 'is_default' => true]],
        ])->assertJsonValidationErrors(['price']);
        $this->postJson('/api/v1/admin/products', [
            'type' => 'constructor', 'name' => ['az' => 'B'], 'category_id' => $this->roses->id,
            'stems_min' => 5, 'stems_max' => 10, 'stems_default' => 20, 'stems_presets' => [3],
            'stem_options' => [['height' => 10, 'stem_price' => 1, 'is_default' => true], ['height' => 20, 'stem_price' => 1, 'is_default' => true]],
        ])->assertJsonValidationErrors(['stems_default', 'stems_presets', 'stem_options']);
    }

    public function test_photos_order_and_trash(): void
    {
        Storage::fake('public');
        $this->actingAsStaff(...self::ALL);
        $product = Product::create(['type' => 'constructor', 'name' => ['az' => 'Güllər'], 'category_id' => $this->roses->id, 'stems_min' => 1, 'stems_max' => 101, 'stems_default' => 11]);
        $product->stemOptions()->create(['height' => 50, 'stem_price' => 300, 'is_default' => true]);

        $first = $this->postJson("/api/v1/admin/products/{$product->id}/photos", ['image' => UploadedFile::fake()->image('a.jpg', 800, 1000)])->assertOk()->json('data.photos.0.id');
        $second = $this->postJson("/api/v1/admin/products/{$product->id}/photos", ['image' => UploadedFile::fake()->image('b.jpg', 800, 1000)])->assertOk()
            ->assertJsonStructure(['data' => ['photos' => [['conversions' => ['thumb', 'card', 'large']]]]])->json('data.photos.1.id');

        $this->postJson("/api/v1/admin/products/{$product->id}/photos/reorder", ['ids' => [$second, $first]])->assertNoContent();
        $this->getJson("/api/v1/admin/products/{$product->id}")->assertJsonPath('data.photo.id', $second);

        // Another product's photo is not touched through this one, neither in the order nor by deleting.
        $other = Product::create(['type' => 'bouquet', 'name' => ['az' => 'Başqa'], 'category_id' => $this->roses->id, 'price' => 100]);
        $this->postJson("/api/v1/admin/products/{$other->id}/photos/reorder", ['ids' => [$first]])->assertUnprocessable();
        $this->deleteJson("/api/v1/admin/products/{$other->id}/photos/{$first}")->assertNotFound();
        $this->assertCount(2, $product->fresh()->getMedia('photos'));
        $other->forceDelete();

        $this->deleteJson("/api/v1/admin/products/{$product->id}/photos/{$first}")->assertNoContent();
        $this->getJson("/api/v1/admin/products/{$product->id}")->assertJsonCount(1, 'data.photos');

        $this->deleteJson("/api/v1/admin/products/{$product->id}")->assertNoContent();
        $this->getJson('/api/v1/admin/products')->assertJsonCount(0, 'data');
        $this->getJson('/api/v1/admin/products?filter[trashed]=only')->assertJsonCount(1, 'data');
        $this->postJson("/api/v1/admin/products/{$product->id}/restore")->assertOk();
    }

    public function test_admin_list_filters(): void
    {
        $this->actingAsStaff(...self::ALL);
        $sub = Category::create(['name' => ['az' => 'Qırmızı güllər'], 'parent_id' => $this->roses->id]);
        Product::create(['type' => 'bouquet', 'name' => ['az' => 'Bir', 'ru' => 'Один'], 'sku' => 'B-1', 'category_id' => $sub->id, 'price' => 100]);
        Product::create(['type' => 'bouquet', 'name' => ['az' => 'İki'], 'category_id' => Category::create(['name' => ['az' => 'X']])->id, 'price' => 100, 'sale_percent' => 10]);
        Product::create(['type' => 'addon', 'name' => ['az' => 'Şokolad'], 'price' => 900]);
        $constructor = Product::create(['type' => 'constructor', 'name' => ['az' => 'Konstruktor'], 'category_id' => $this->roses->id, 'stems_min' => 1, 'stems_max' => 51, 'stems_default' => 11]);
        $constructor->stemOptions()->create(['height' => 50, 'stem_price' => 300, 'is_default' => true]);

        // A constructor in the list is priced from its options (loaded with the list, not one by one).
        $this->getJson('/api/v1/admin/products?filter[type]=constructor')->assertOk()->assertJsonPath('data.0.quote.price', 3300);
        $this->getJson('/api/v1/admin/products?filter[category]='.$this->roses->id)->assertJsonCount(2, 'data');
        $this->getJson('/api/v1/admin/products?filter[search]=один')->assertJsonPath('data.0.sku', 'B-1');
        $this->getJson('/api/v1/admin/products?filter[search]=b-1')->assertJsonCount(1, 'data');
        $this->getJson('/api/v1/admin/products?filter[type]=addon')->assertJsonPath('data.0.name.az', 'Şokolad');
        $this->getJson('/api/v1/admin/products?filter[on_sale]=1')->assertJsonPath('data.0.name.az', 'İki');
    }

    public function test_storefront_list_filters_sorts_and_badges(): void
    {
        $sub = Category::create(['name' => ['az' => 'Qırmızı güllər'], 'parent_id' => $this->roses->id]);
        $love = Tag::create(['type' => TagType::Occasion, 'name' => ['az' => 'Sevgi', 'ru' => 'Любовь']]);
        $style = Attribute::create(['name' => ['az' => 'Üslub'], 'code' => 'uslub', 'type' => 'multiselect']);
        $classic = $style->values()->create(['name' => ['az' => 'Klassik'], 'code' => 'klassik']);

        $cheap = $this->product(['name' => ['az' => 'Ucuz'], 'category_id' => $sub->id, 'price' => 5000, 'is_new' => true]);
        $cheap->tags()->attach($love);
        $cheap->attributeValues()->create(['attribute_id' => $style->id, 'attribute_value_id' => $classic->id]);
        $this->product(['name' => ['az' => 'Bahalı'], 'category_id' => $this->roses->id, 'price' => 20000, 'sale_percent' => 50, 'is_bestseller' => true]);
        $this->product(['name' => ['az' => 'Gizli'], 'category_id' => $this->roses->id, 'price' => 1, 'is_active' => false]);
        $this->product(['type' => 'addon', 'name' => ['az' => 'Şokolad'], 'category_id' => null, 'price' => 900]);

        $this->getJson('/api/v1/store/products?category=guller')->assertOk()
            ->assertJsonPath('meta.total', 2)
            // Bestsellers first.
            ->assertJsonPath('data.0.name', 'Bahalı')
            ->assertJsonPath('data.0.price', 10000)
            ->assertJsonPath('data.0.old_price', 20000)
            ->assertJsonPath('data.0.badges', ['sale', 'bestseller']);
        $this->getJson('/api/v1/store/products?sort=-price')->assertJsonPath('data.*.name', ['Bahalı', 'Ucuz']);
        // By today's price: 100 ₼ after the sale, not 200 ₼.
        $this->getJson('/api/v1/store/products?price_max=10000')->assertJsonCount(2, 'data');
        $this->getJson('/api/v1/store/products?price_min=6000')->assertJsonPath('data.*.name', ['Bahalı']);
        $this->getJson('/api/v1/store/products?sale=1')->assertJsonPath('data.*.name', ['Bahalı']);
        $this->getJson('/api/v1/store/products?tag=sevgi')->assertJsonPath('data.*.name', ['Ucuz']);
        $this->getJson('/api/v1/store/products?uslub=klassik,rustik')->assertJsonPath('data.*.name', ['Ucuz']);
        $this->getJson('/api/v1/store/addons')->assertJsonPath('data.*.name', ['Şokolad']);
    }

    public function test_an_add_on_opens_without_going_round_in_circles(): void
    {
        $this->product(['type' => 'addon', 'name' => ['az' => 'Şokolad', 'ru' => 'Шоколад'], 'category_id' => null, 'price' => 900]);

        // Opened over "Anything else?" at checkout; not for search engines. It used to answer 301 to its own address.
        $this->getJson('/api/v1/store/products/shokolad?locale=ru')->assertOk()
            ->assertJsonPath('data.name', 'Шоколад')
            ->assertJsonPath('data.seo.noindex', true);
        // The other language's slug still leads to this one, once.
        $this->getJson('/api/v1/store/products/sokolad?locale=ru')->assertStatus(301)->assertJsonPath('redirect.slug', 'shokolad');
    }

    public function test_product_page_links_to_its_visible_pages(): void
    {
        $product = $this->product(['name' => ['az' => 'Buket', 'ru' => 'Букет'], 'category_id' => $this->roses->id]);
        $gifts = Category::create(['name' => ['az' => 'Hədiyyələr', 'ru' => 'Подарки']]);
        $hidden = Category::create(['name' => ['az' => 'Gizli', 'ru' => 'Скрытая'], 'is_active' => false]);
        $product->categories()->attach([$gifts->id, $hidden->id, $this->roses->id]);
        $product->tags()->attach(Tag::create(['type' => TagType::Occasion, 'name' => ['az' => 'Ad günü', 'ru' => 'День рождения']]));

        // "Often searched": the main category once, the extra ones that are shown, occasions; hidden ones never.
        $this->getJson('/api/v1/store/products/buket?locale=ru')->assertOk()
            ->assertJsonPath('data.links', [
                ['name' => 'Розы', 'path' => '/ru/catalog/rozy'],
                ['name' => 'Подарки', 'path' => '/ru/catalog/podarki'],
                ['name' => 'День рождения', 'path' => '/ru/occasion/den-rozhdeniya'],
            ]);
    }

    public function test_product_page_joins_height_and_diameter_into_one_size_line(): void
    {
        $product = $this->product(['name' => ['az' => 'Buket', 'ru' => 'Букет'], 'category_id' => $this->roses->id]);
        $count = Attribute::create(['name' => ['az' => 'Say', 'ru' => 'Количество'], 'code' => 'say', 'type' => 'number', 'unit' => ['az' => 'əd.', 'ru' => 'шт']]);
        [$height, $diameter] = array_map(fn (string $code) => Attribute::create(['name' => ['az' => $code], 'code' => $code, 'type' => 'number', 'unit' => ['az' => 'sm', 'ru' => 'см']]), Attribute::SIZE);
        $style = Attribute::create(['name' => ['az' => 'Üslub'], 'code' => 'uslub', 'type' => 'select', 'is_visible' => false]);
        $product->attributeValues()->createMany([
            ['attribute_id' => $count->id, 'number' => 25],
            ['attribute_id' => $height->id, 'number' => 45],
            ['attribute_id' => $diameter->id, 'number' => 40.5],
            ['attribute_id' => $style->id, 'attribute_value_id' => $style->values()->create(['name' => ['az' => 'Zərif'], 'code' => 'zerif'])->id],
        ]);

        // One "Size" line where the height was, the unit once; an attribute hidden from the page stays out.
        $this->getJson('/api/v1/store/products/buket?locale=ru')->assertOk()
            ->assertJsonCount(2, 'data.attributes')
            ->assertJsonPath('data.attributes.0.values.0.name', '25 шт')
            ->assertJsonPath('data.attributes.1.code', 'size')
            ->assertJsonPath('data.attributes.1.name', 'Размер')
            ->assertJsonPath('data.attributes.1.values.0.name', '45 × 40.5 см');
        $this->assertSame('Ölçü', $this->getJson('/api/v1/store/products/buket?locale=az')->json('data.attributes.1.name'));

        // Only one of the two: as it is.
        $product->attributeValues()->where('attribute_id', $diameter->id)->delete();
        $this->getJson('/api/v1/store/products/buket?locale=ru')->assertJsonPath('data.attributes.1.code', 'hundurluk')
            ->assertJsonPath('data.attributes.1.values.0.name', '45 см');
    }

    public function test_a_shared_product_link_gets_a_jpeg_1200_by_630_and_a_description_with_the_price(): void
    {
        Storage::fake('public');
        $product = $this->product(['name' => ['az' => 'Zəriflik', 'ru' => 'Нежность'], 'category_id' => $this->roses->id, 'price' => 8900, 'sku' => 'B-101']);
        $product->addMedia(UploadedFile::fake()->image('tall.jpg', 800, 1000))->toMediaCollection('photos');

        $seo = $this->getJson('/api/v1/store/products/nezhnost?locale=ru')->assertOk()
            ->assertJsonPath('data.sku', 'B-101')
            ->assertJsonPath('data.seo.og_image_alt', 'Нежность')
            ->json('data.seo');
        // Not described: a sentence with the price and delivery; in Azerbaijani on the Azerbaijani page.
        $this->assertStringStartsWith('Нежность — 89 ₼. Закажите с доставкой по Баку', $seo['description']);
        $this->assertStringStartsWith('Zəriflik — 89 ₼.', $this->getJson('/api/v1/store/products/zeriflik?locale=az')->json('data.seo.description'));

        // The share picture: a JPEG of 1200×630 next to the photo's files, made once, gone with the photo.
        $path = str($seo['og_image'])->after('/storage/')->toString();
        Storage::disk('public')->assertExists($path);
        [$width, $height, $type] = getimagesizefromstring(Storage::disk('public')->get($path));
        $this->assertSame([1200, 630, IMAGETYPE_JPEG], [$width, $height, $type]);
        $product->getFirstMedia('photos')->delete();
        Storage::disk('public')->assertMissing($path);
    }

    public function test_a_cart_asks_for_its_products_in_the_pages_language(): void
    {
        Storage::fake('public');
        $shown = $this->product(['name' => ['az' => 'Buket', 'ru' => 'Букет'], 'category_id' => $this->roses->id, 'price' => 5000]);
        $bare = $this->product(['name' => ['az' => 'Şəkilsiz'], 'category_id' => $this->roses->id, 'price' => 5000]);
        $hidden = $this->product(['name' => ['az' => 'Gizli'], 'category_id' => $this->roses->id, 'price' => 5000, 'is_active' => false]);
        $shown->addMedia(UploadedFile::fake()->image('new.jpg', 800, 1000))->toMediaCollection('photos');

        $this->getJson("/api/v1/store/products/cart?ids={$shown->id},{$bare->id},{$hidden->id},999999&locale=az")->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.id', $shown->id)
            ->assertJsonPath('data.0.name', 'Buket')
            ->assertJsonPath('data.0.path', '/az/'.$shown->storefrontPath(Locale::Az))
            ->assertJsonPath('data.0.photo', fn ($url) => str_contains($url, 'new-thumb'))
            ->assertJsonPath('data.1.photo', null);
        $this->getJson("/api/v1/store/products/cart?ids={$shown->id},{$bare->id}&locale=ru")
            ->assertJsonPath('data.0.name', 'Букет')
            ->assertJsonPath('data.1.name', 'Şəkilsiz');
        $this->getJson('/api/v1/store/products/cart?ids=1;drop')->assertJsonValidationErrors('ids');
    }

    public function test_storefront_product_page_constructor_similar_and_redirect(): void
    {
        $product = $this->product([
            'type' => 'constructor', 'name' => ['az' => 'Güllər', 'ru' => 'Розы'], 'category_id' => $this->roses->id,
            'stems_min' => 5, 'stems_max' => 101, 'stems_default' => 25, 'stems_presets' => [25, 51], 'price' => null, 'sale_percent' => 10,
        ]);
        $product->stemOptions()->create(['height' => 50, 'stem_price' => 400, 'is_default' => true]);
        $product->packagings()->attach(Packaging::create(['name' => ['az' => 'Lent', 'ru' => 'Лента'], 'price' => 0]), ['is_default' => true]);
        $product->refreshBasePrice();
        $similar = $this->product(['name' => ['az' => 'Oxşar'], 'category_id' => $this->roses->id, 'price' => 9000]);
        $this->product(['name' => ['az' => 'Uzaq'], 'category_id' => Category::create(['name' => ['az' => 'Başqa']])->id, 'price' => 99000]);

        $this->getJson('/api/v1/store/products/rozy?locale=ru')->assertOk()
            ->assertJsonPath('data.name', 'Розы')
            // 25 × 4 ₼ = 100 ₼, −10% = 90 ₼.
            ->assertJsonPath('data.price', 9000)
            ->assertJsonPath('data.old_price', 10000)
            ->assertJsonPath('data.constructor.stems.presets', [25, 51])
            ->assertJsonPath('data.constructor.stem_options.0.name', '50 см')
            ->assertJsonPath('data.constructor.packagings.0.name', 'Лента')
            ->assertJsonPath('data.breadcrumbs.1.name', 'Розы')
            ->assertJsonPath('data.json_ld.0.offers.price', '90.00');

        $this->getJson('/api/v1/store/products/rozy/similar?locale=ru')->assertOk()->assertJsonPath('data.0.id', $similar->id);

        $product->update(['slug' => ['az' => 'qizil-guller', 'ru' => 'rozy']]);
        $this->getJson('/api/v1/store/products/guller?locale=az')->assertStatus(301)->assertJsonPath('redirect.path', '/az/product/qizil-guller');
    }

    private function product(array $attributes): Product
    {
        $product = Product::create(['type' => 'bouquet', ...$attributes]);
        $product->refreshBasePrice();

        return $product;
    }

    public function test_ranges_hold_when_only_one_end_is_changed(): void
    {
        $this->actingAsStaff(...self::ALL);
        $rose = Product::create(['type' => 'constructor', 'name' => ['az' => 'Qızılgül'], 'category_id' => $this->roses->id,
            'stems_min' => 1, 'stems_max' => 30, 'stems_default' => 11, 'sale_percent' => 10, 'sale_starts_on' => '2026-12-01', 'sale_ends_on' => '2026-12-10']);
        $rose->stemOptions()->create(['height' => 50, 'stem_price' => 300, 'is_default' => true]);

        // The saved other end counts: no "from 50" stems with "at most 30", no sale ending before it starts.
        $this->patchJson("/api/v1/admin/products/{$rose->id}", ['stems_min' => 50])->assertJsonValidationErrors('stems_max');
        $this->patchJson("/api/v1/admin/products/{$rose->id}", ['stems_max' => 0])->assertJsonValidationErrors('stems_max');
        $this->patchJson("/api/v1/admin/products/{$rose->id}", ['sale_starts_on' => '2026-12-20'])->assertJsonValidationErrors('sale_ends_on');
        $this->patchJson("/api/v1/admin/products/{$rose->id}", ['sale_ends_on' => '2026-11-20'])->assertJsonValidationErrors('sale_ends_on');
        $this->assertSame([1, 30, '2026-12-01'], [$rose->fresh()->stems_min, $rose->fresh()->stems_max, $rose->fresh()->sale_starts_on->toDateString()]);

        // Both moved together, or one within the other: fine.
        $this->patchJson("/api/v1/admin/products/{$rose->id}", ['stems_min' => 5, 'stems_default' => 11])->assertOk();
        $this->patchJson("/api/v1/admin/products/{$rose->id}", ['sale_starts_on' => '2026-12-20', 'sale_ends_on' => '2026-12-25'])->assertOk();
        $this->patchJson("/api/v1/admin/products/{$rose->id}", ['sale_starts_on' => null])->assertOk();
    }
}
