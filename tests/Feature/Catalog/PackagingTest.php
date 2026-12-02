<?php

namespace Tests\Feature\Catalog;

use App\Enums\Permission;
use App\Models\Category;
use App\Models\FlowerColor;
use App\Models\Packaging;
use App\Models\Product;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/** The wrappings a constructor offers: their list, price (it moves the product's price), photo, order and removal. */
class PackagingTest extends TestCase
{
    use RefreshDatabase;

    public function test_packagings_need_their_permission(): void
    {
        $this->actingAsStaff(Permission::ProductsView);
        $this->getJson('/api/v1/admin/packagings')->assertOk();
        $this->postJson('/api/v1/admin/packagings', ['name' => ['az' => 'Lent'], 'price' => 100])->assertForbidden();

        $box = Packaging::create(['name' => ['az' => 'Qutu'], 'price' => 100]);
        $this->patchJson("/api/v1/admin/packagings/{$box->id}", ['price' => 1])->assertForbidden();
        $this->deleteJson("/api/v1/admin/packagings/{$box->id}")->assertForbidden();
        $this->postJson('/api/v1/admin/packagings/reorder', ['ids' => [$box->id]])->assertForbidden();
        $this->assertSame(100, $box->fresh()->price);
    }

    public function test_a_packagings_price_and_removal_move_the_constructors_price(): void
    {
        $this->actingAsStaff(Permission::ProductsView, Permission::ProductsCreate, Permission::ProductsUpdate);
        $category = Category::create(['name' => ['az' => 'Güllər']]);

        $kraft = $this->postJson('/api/v1/admin/packagings', ['name' => ['az' => 'Kraft', 'ru' => 'Крафт'], 'price' => 300])
            ->assertCreated()->assertJsonPath('data.name.ru', 'Крафт')->json('data.id');
        $this->postJson('/api/v1/admin/packagings', ['name' => ['ru' => 'Без az'], 'price' => 300])->assertJsonValidationErrors('name.az');
        $this->postJson('/api/v1/admin/packagings', ['name' => ['az' => 'Mənfi'], 'price' => -1])->assertJsonValidationErrors('price');

        $rose = $this->postJson('/api/v1/admin/products', [
            'type' => 'constructor', 'name' => ['az' => 'Qızılgül'], 'category_id' => $category->id,
            'stems_min' => 1, 'stems_max' => 101, 'stems_default' => 10,
            'stem_options' => [['height' => 50, 'stem_price' => 500, 'is_default' => true]],
            'colors' => [['flower_color_id' => FlowerColor::idOf('qirmizi')]],
            'packagings' => [['id' => $kraft, 'is_default' => true]],
        ])->assertCreated()->json('data.id');
        $this->assertSame(5300, Product::find($rose)->base_price);

        // A dearer wrapping: the product's price "from" follows at once.
        $this->patchJson("/api/v1/admin/packagings/{$kraft}", ['price' => 800])->assertOk()->assertJsonPath('data.price', 800)->assertJsonPath('data.products_count', 1);
        $this->assertSame(5800, Product::find($rose)->base_price);

        // Removed: gone from the product, which costs its stems alone.
        $this->deleteJson("/api/v1/admin/packagings/{$kraft}")->assertNoContent();
        $this->assertNull(Packaging::find($kraft));
        $this->assertSame(5000, Product::find($rose)->base_price);
        $this->getJson("/api/v1/admin/products/{$rose}")->assertJsonCount(0, 'data.packagings');
    }

    public function test_the_list_is_ordered_and_each_has_a_photo(): void
    {
        Storage::fake('public');
        $this->actingAsStaff(Permission::ProductsView, Permission::ProductsUpdate);
        $a = Packaging::create(['name' => ['az' => 'A'], 'price' => 0]);
        $b = Packaging::create(['name' => ['az' => 'B'], 'price' => 0]);

        $this->postJson('/api/v1/admin/packagings/reorder', ['ids' => [$b->id, $a->id]])->assertNoContent();
        $this->getJson('/api/v1/admin/packagings')->assertOk()->assertJsonPath('data.*.id', [$b->id, $a->id]);
        // The whole list or nothing.
        $this->postJson('/api/v1/admin/packagings/reorder', ['ids' => [$a->id]])->assertJsonValidationErrors('ids');

        $this->postJson("/api/v1/admin/packagings/{$a->id}/image", ['image' => UploadedFile::fake()->image('a.jpg', 300, 300)])->assertJsonValidationErrors('image');
        $this->postJson("/api/v1/admin/packagings/{$a->id}/image", ['image' => UploadedFile::fake()->create('a.svg', 10, 'image/svg+xml')])->assertJsonValidationErrors('image');
        $this->postJson("/api/v1/admin/packagings/{$a->id}/image", ['image' => UploadedFile::fake()->image('a.jpg', 400, 400)])->assertOk();
        $this->assertNotNull($a->fresh()->getFirstMedia('image'));

        $this->deleteJson("/api/v1/admin/packagings/{$a->id}/image")->assertNoContent();
        $this->assertNull($a->fresh()->getFirstMedia('image'));
    }
}
