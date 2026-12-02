<?php

namespace Tests\Feature\Catalog;

use App\Enums\Permission;
use App\Models\Category;
use App\Models\FlowerColor;
use App\Models\Product;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** The shop's colours of flowers and constructors choosing from them; heights in centimetres. */
class FlowerColorTest extends TestCase
{
    use RefreshDatabase;

    public function test_list_comes_filled_and_is_edited_by_who_edits_products(): void
    {
        $this->actingAsStaff(Permission::ProductsView);
        $this->getJson('/api/v1/admin/flower-colors')->assertOk()
            ->assertJsonPath('data.0.code', 'qirmizi')
            ->assertJsonPath('data.0.name.ru', 'Красный');
        $this->postJson('/api/v1/admin/flower-colors', ['name' => ['az' => 'Tiffani']])->assertForbidden();

        $this->actingAsStaff(Permission::ProductsView, Permission::ProductsUpdate);
        // The code is made from the Azerbaijani name.
        $id = $this->postJson('/api/v1/admin/flower-colors', ['name' => ['az' => 'Tiffani mavisi', 'ru' => 'Тиффани'], 'hex' => '#81d8d0'])
            ->assertCreated()->assertJsonPath('data.code', 'tiffani-mavisi')->assertJsonPath('data.hex', '#81D8D0')->json('data.id');
        $this->postJson('/api/v1/admin/flower-colors', ['name' => ['az' => 'X'], 'code' => 'qirmizi'])->assertJsonValidationErrors('code');
        $this->patchJson("/api/v1/admin/flower-colors/{$id}", ['is_active' => false])->assertOk()->assertJsonPath('data.is_active', false);
        $this->deleteJson("/api/v1/admin/flower-colors/{$id}")->assertNoContent();
    }

    public function test_constructor_takes_names_from_the_list_and_heights_as_numbers(): void
    {
        $this->actingAsStaff(Permission::ProductsView, Permission::ProductsCreate, Permission::ProductsUpdate);
        $category = Category::create(['name' => ['az' => 'Güllər']]);
        $payload = [
            'type' => 'constructor', 'name' => ['az' => 'Gül'], 'category_id' => $category->id,
            'stems_min' => 1, 'stems_max' => 51, 'stems_default' => 5,
            'stem_options' => [['height' => 60, 'stem_price' => 400, 'is_default' => true], ['height' => 80, 'stem_price' => 500]],
            'colors' => [['flower_color_id' => FlowerColor::idOf('qirmizi')]],
        ];

        $p = $this->postJson('/api/v1/admin/products', [...$payload, 'stem_options' => [['height' => 60, 'stem_price' => 1], ['height' => 60, 'stem_price' => 2]]])
            ->assertJsonValidationErrors('stem_options.1.height');
        // One flower in one colour: another colour is another product.
        $this->postJson('/api/v1/admin/products', [...$payload, 'colors' => [['flower_color_id' => FlowerColor::idOf('ag')], ['flower_color_id' => FlowerColor::idOf('qirmizi')]]])
            ->assertJsonValidationErrors('colors');

        $p = $this->postJson('/api/v1/admin/products', $payload)->assertCreated()
            ->assertJsonPath('data.stem_options.0.name', ['az' => '60 sm', 'ru' => '60 см'])
            ->assertJsonPath('data.colors.0.name.ru', 'Красный')
            ->assertJsonPath('data.colors.0.color', '#C8102E')
            ->json('data');

        // Heights may swap places with their values.
        $this->patchJson("/api/v1/admin/products/{$p['id']}", ['stem_options' => [
            ['id' => $p['stem_options'][0]['id'], 'height' => 80, 'stem_price' => 400, 'is_default' => true],
            ['id' => $p['stem_options'][1]['id'], 'height' => 60, 'stem_price' => 500],
        ]])->assertOk()->assertJsonPath('data.stem_options.0.height', 80);

        // A colour hidden in the list stays where it was, but is not chosen anew; one in use is not removed.
        $red = FlowerColor::query()->where('code', 'qirmizi')->first();
        $red->update(['is_active' => false]);
        $this->patchJson("/api/v1/admin/products/{$p['id']}", ['colors' => [['flower_color_id' => $red->id]]])->assertOk();
        $this->postJson('/api/v1/admin/products', [...$payload, 'name' => ['az' => 'Başqa'], 'stem_options' => [['height' => 60, 'stem_price' => 1, 'is_default' => true]]])
            ->assertJsonValidationErrors('colors.0.flower_color_id');
        $this->actingAsStaff(Permission::ProductsView, Permission::ProductsUpdate);
        $this->deleteJson("/api/v1/admin/flower-colors/{$red->id}")->assertUnprocessable();

        $this->getJson('/api/v1/store/products/gul?locale=ru')->assertOk()
            ->assertJsonPath('data.colors.0.name', 'Красный')
            ->assertJsonPath('data.colors.0.code', 'qirmizi');
    }

    public function test_the_catalog_is_filtered_by_the_colours_constructors_come_in(): void
    {
        $category = Category::create(['name' => ['az' => 'Xrizantemlər'], 'is_active' => true]);
        $other = Category::create(['name' => ['az' => 'Güllər'], 'is_active' => true]);
        $make = function (string $name, Category $in, array $colors) {
            $product = Product::create(['type' => 'constructor', 'name' => ['az' => $name], 'category_id' => $in->id, 'is_active' => true, 'stems_min' => 1, 'stems_max' => 51, 'stems_default' => 5]);
            $product->stemOptions()->create(['height' => 60, 'stem_price' => 300, 'is_default' => true]);
            foreach ($colors as [$code, $active]) {
                $product->colors()->create(['flower_color_id' => FlowerColor::idOf($code), 'is_active' => $active]);
            }
            $product->refreshBasePrice();
        };
        $make('Xrizantem', $category, [['ag', true], ['qirmizi', true], ['sari', false]]);
        $make('Gül', $other, [['bordo', true]]);

        // A category offers only the colours its flowers come in, those on sale, in the palette's order.
        $this->getJson("/api/v1/store/products?category={$category->slug}&locale=az")->assertOk()
            ->assertJsonPath('meta.colors.*.code', ['qirmizi', 'ag']);
        $this->getJson('/api/v1/store/products?color=ag&locale=ru')->assertJsonCount(1, 'data')
            ->assertJsonPath('meta.colors.*.code', ['qirmizi', 'bordo', 'ag']);
        $this->getJson('/api/v1/store/products?color=sari')->assertJsonCount(0, 'data');
        $this->getJson('/api/v1/store/products?color=bordo,ag')->assertJsonCount(2, 'data');
    }

    public function test_the_catalog_is_searched_by_words_forgiving_letters_and_case(): void
    {
        $category = Category::create(['name' => ['az' => 'Güllər'], 'is_active' => true]);
        $rose = Product::create(['type' => 'constructor', 'name' => ['az' => 'Qızılgül', 'ru' => 'Роза'], 'category_id' => $category->id, 'is_active' => true, 'stems_min' => 1, 'stems_max' => 51, 'stems_default' => 5]);
        $rose->stemOptions()->create(['height' => 60, 'stem_price' => 300, 'is_default' => true]);
        $rose->colors()->create(['flower_color_id' => FlowerColor::idOf('qirmizi'), 'is_active' => true]);
        $rose->refreshBasePrice();
        Product::create(['type' => 'bouquet', 'name' => ['az' => 'Zəriflik', 'ru' => 'Нежность'], 'category_id' => $category->id, 'price' => 8900, 'is_active' => true]);
        Product::create(['type' => 'addon', 'name' => ['az' => 'Şokolad', 'ru' => 'Шоколад'], 'price' => 650, 'is_active' => true]);
        Product::create(['type' => 'bouquet', 'name' => ['az' => 'Gizli zəriflik'], 'category_id' => $category->id, 'price' => 100, 'is_active' => false]);
        $names = fn (string $q) => $this->getJson('/api/v1/store/products?locale=ru&q='.urlencode($q))->assertOk()->json('data.*.name');

        $this->assertSame(['Zəriflik'], $this->getJson('/api/v1/store/products?locale=az&q=ZERIF')->json('data.*.name'));
        $this->assertCount(1, $names('qizilgul'));
        $this->assertCount(1, $names('QIZIL'));
        $this->assertCount(1, $names('нежн'));
        // The colour is not in the name of a flower by the stem: found by the palette.
        $this->assertCount(1, $names('роза красная'));
        $this->assertCount(0, $names('роза белая'));
        $this->assertCount(1, $names('розы'));
        $this->assertCount(1, $names('güllər'));
        $this->assertCount(1, $names(strtolower($rose->fresh()->sku)));
        // A whole word finds its own forms, not a longer word that starts the same: "роза" is not "розовые"; being
        // typed ("роз") it still is.
        Product::create(['type' => 'bouquet', 'name' => ['az' => 'Çəhrayı pionlar', 'ru' => 'Розовые пионы'], 'category_id' => $category->id, 'price' => 9900, 'is_active' => true]);
        Product::create(['type' => 'bouquet', 'name' => ['az' => 'Buket', 'ru' => 'Букет из роз с пионовидными'], 'category_id' => $category->id, 'price' => 9900, 'is_active' => true]);
        $this->assertCount(2, $names('роза'));
        $this->assertCount(3, $names('роз'));
        $this->assertCount(1, $names('пионовидные'));
        // Add-ons and hidden products are not in the catalog; % is a letter, not "anything".
        $this->assertCount(0, $names('шоколад'));
        $this->assertCount(0, $names('%'));
        $this->assertCount(4, $names(''));
    }

    public function test_a_bouquet_comes_in_palette_colours_too(): void
    {
        $this->actingAsStaff(Permission::ProductsView, Permission::ProductsCreate, Permission::ProductsUpdate);
        $category = Category::create(['name' => ['az' => 'Buketlər'], 'is_active' => true]);
        $base = ['type' => 'bouquet', 'name' => ['az' => 'Zəriflik'], 'category_id' => $category->id, 'price' => 8900, 'is_active' => true];

        // Only the colour itself: no photo, no default, nothing to choose.
        $this->postJson('/api/v1/admin/products', [...$base, 'colors' => [['flower_color_id' => FlowerColor::idOf('ag'), 'media_id' => 1]]])->assertJsonValidationErrors('colors.0');
        $this->postJson('/api/v1/admin/products', [...$base, 'type' => 'addon', 'colors' => [['flower_color_id' => FlowerColor::idOf('ag')]]])->assertJsonValidationErrors('colors');
        $id = $this->postJson('/api/v1/admin/products', [...$base, 'colors' => [['flower_color_id' => FlowerColor::idOf('ag')], ['flower_color_id' => FlowerColor::idOf('pudra')]]])
            ->assertCreated()->assertJsonCount(2, 'data.colors')->json('data.id');

        $this->getJson('/api/v1/store/products?color=pudra')->assertJsonPath('data.*.name', ['Zəriflik'])->assertJsonPath('meta.colors.*.code', ['pudra', 'ag']);
        $this->getJson('/api/v1/store/products/zeriflik?locale=ru')->assertJsonPath('data.colors.*.name', ['Белый', 'Пудровый'])->assertJsonPath('data.constructor', null);
        $this->postJson("/api/v1/admin/products/{$id}/copy")->assertCreated()->assertJsonCount(2, 'data.colors');
    }

    public function test_the_palette_and_products_are_ordered_by_whole_lists(): void
    {
        $this->actingAsStaff(Permission::ProductsView, Permission::ProductsUpdate);
        $ids = FlowerColor::query()->orderBy('position')->pluck('id')->all();

        $this->postJson('/api/v1/admin/flower-colors/reorder', ['ids' => array_reverse($ids)])->assertNoContent();
        $this->assertSame(array_reverse($ids), FlowerColor::query()->orderBy('position')->pluck('id')->all());
        $this->postJson('/api/v1/admin/flower-colors/reorder', ['ids' => [$ids[0]]])->assertJsonValidationErrors('ids');

        $category = Category::create(['name' => ['az' => 'Əlavələr']]);
        $card = Product::create(['type' => 'addon', 'name' => ['az' => 'Kart'], 'category_id' => $category->id, 'price' => 100]);
        $ball = Product::create(['type' => 'addon', 'name' => ['az' => 'Şar'], 'category_id' => $category->id, 'price' => 100]);
        $bouquet = Product::create(['type' => 'bouquet', 'name' => ['az' => 'Buket'], 'category_id' => $category->id, 'price' => 100]);

        $this->postJson('/api/v1/admin/products/reorder', ['type' => 'addon', 'ids' => [$ball->id, $card->id]])->assertNoContent();
        $this->assertSame([$ball->id, $card->id], Product::query()->where('type', 'addon')->orderBy('position')->pluck('id')->all());
        // A product of another type is not in this list.
        $this->postJson('/api/v1/admin/products/reorder', ['type' => 'addon', 'ids' => [$ball->id, $card->id, $bouquet->id]])->assertUnprocessable();
    }
}
