<?php

namespace Tests\Feature\Catalog;

use App\Enums\Permission;
use App\Models\Category;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class CategoryTest extends TestCase
{
    use RefreshDatabase;

    private const ALL = [Permission::CategoriesView, Permission::CategoriesCreate, Permission::CategoriesUpdate, Permission::CategoriesDelete];

    public function test_categories_need_permission(): void
    {
        $this->actingAsStaff(Permission::CategoriesView);

        $this->getJson('/api/v1/admin/categories')->assertOk();
        $this->postJson('/api/v1/admin/categories', ['name' => ['az' => 'Güllər']])->assertForbidden();
    }

    public function test_create_makes_slugs_per_language_and_puts_it_last(): void
    {
        $this->actingAsStaff(...self::ALL);
        Category::create(['name' => ['az' => 'Buketlər']]);

        $response = $this->postJson('/api/v1/admin/categories', [
            'name' => ['az' => 'Qırmızı güllər', 'ru' => 'Красные розы'],
            'description' => ['az' => 'Ən təzə güllər', 'ru' => ''],
            'icon' => 'rose',
            'show_on_home' => true,
            'seo' => ['title' => ['az' => 'Bakıda qırmızı güllər'], 'noindex' => false],
        ])->assertCreated();

        $response->assertJsonPath('data.slug', ['az' => 'qirmizi-guller', 'ru' => 'krasnye-rozy'])
            ->assertJsonPath('data.description', ['az' => 'Ən təzə güllər'])
            ->assertJsonPath('data.position', 2)
            ->assertJsonPath('data.icon', 'rose')
            ->assertJsonPath('data.seo.title.az', 'Bakıda qırmızı güllər')
            ->assertJsonPath('data.urls.ru', 'http://localhost:3000/ru/catalog/krasnye-rozy');
    }

    public function test_unknown_icon_and_taken_slug_are_rejected(): void
    {
        $this->actingAsStaff(...self::ALL);
        Category::create(['name' => ['az' => 'Güllər']]);

        $this->postJson('/api/v1/admin/categories', [
            'name' => ['az' => 'Başqa'],
            'icon' => 'skull',
            // Typed by hand, made a slug first: then it collides.
            'slug' => ['az' => 'Güllər'],
        ])->assertUnprocessable()->assertJsonValidationErrors(['icon', 'slug.az']);
    }

    public function test_rename_keeps_the_slug_and_an_edited_slug_redirects_from_the_old_one(): void
    {
        $this->actingAsStaff(...self::ALL);
        $category = Category::create(['name' => ['az' => 'Güllər']]);
        // Without its own Russian name the Russian page borrows the Azerbaijani slug.
        $this->assertSame(['az' => 'guller', 'ru' => 'guller'], $category->getTranslations('slug'));

        $this->patchJson("/api/v1/admin/categories/{$category->id}", ['name' => ['az' => 'Təzə güllər', 'ru' => 'Розы']])
            ->assertOk()
            // Azerbaijani stays; Russian now has a name of its own and gets its own slug.
            ->assertJsonPath('data.slug', ['az' => 'guller', 'ru' => 'rozy']);
        $this->assertDatabaseHas('slug_redirects', ['model_id' => $category->id, 'locale' => 'ru', 'slug' => 'guller']);

        $this->patchJson("/api/v1/admin/categories/{$category->id}", ['slug' => ['az' => 'Təzə Güllər']])
            ->assertOk()->assertJsonPath('data.slug.az', 'teze-guller');
        $this->assertDatabaseHas('slug_redirects', ['model_id' => $category->id, 'locale' => 'az', 'slug' => 'guller']);

        // An emptied slug is made again from the name.
        $this->patchJson("/api/v1/admin/categories/{$category->id}", ['slug' => ['ru' => '']])
            ->assertOk()->assertJsonPath('data.slug.ru', 'rozy');
    }

    public function test_two_levels_only_and_parent_with_children_is_not_deleted(): void
    {
        $this->actingAsStaff(...self::ALL);
        $top = Category::create(['name' => ['az' => 'Buketlər']]);
        $child = Category::create(['name' => ['az' => 'Gül buketləri'], 'parent_id' => $top->id]);
        $other = Category::create(['name' => ['az' => 'Bitkilər']]);

        // Under a subcategory: no.
        $this->postJson('/api/v1/admin/categories', ['name' => ['az' => 'X'], 'parent_id' => $child->id])
            ->assertUnprocessable()->assertJsonValidationErrors('parent_id');
        // A category with children under another: no.
        $this->patchJson("/api/v1/admin/categories/{$top->id}", ['parent_id' => $other->id])
            ->assertUnprocessable()->assertJsonValidationErrors('parent_id');

        $this->deleteJson("/api/v1/admin/categories/{$top->id}")->assertUnprocessable();
        $this->deleteJson("/api/v1/admin/categories/{$child->id}")->assertNoContent();
        $this->deleteJson("/api/v1/admin/categories/{$top->id}")->assertNoContent();
    }

    public function test_tree_order_and_reorder(): void
    {
        $this->actingAsStaff(...self::ALL);
        $a = Category::create(['name' => ['az' => 'A'], 'position' => 1]);
        $b = Category::create(['name' => ['az' => 'B'], 'position' => 2]);
        $b1 = Category::create(['name' => ['az' => 'B1'], 'parent_id' => $b->id, 'position' => 1]);

        $this->postJson('/api/v1/admin/categories/reorder', ['parent_id' => null, 'ids' => [$b->id, $a->id]])->assertNoContent();
        $this->getJson('/api/v1/admin/categories')->assertOk()
            ->assertJsonPath('data.*.id', [$b->id, $b1->id, $a->id])
            ->assertJsonPath('data.0.children_count', 1);

        // Not the whole level: refused.
        $this->postJson('/api/v1/admin/categories/reorder', ['parent_id' => null, 'ids' => [$a->id]])->assertUnprocessable();
    }

    public function test_photo_and_banner_are_cut_to_their_sizes(): void
    {
        Storage::fake('public');
        $this->actingAsStaff(...self::ALL);
        $category = Category::create(['name' => ['az' => 'Güllər']]);

        $this->postJson("/api/v1/admin/categories/{$category->id}/media/image", ['image' => UploadedFile::fake()->image('a.jpg', 150, 150)])
            ->assertUnprocessable();
        $this->postJson("/api/v1/admin/categories/{$category->id}/media/image", ['image' => UploadedFile::fake()->image('a.jpg', 200, 200)])
            ->assertOk()->assertJsonStructure(['data' => ['image' => ['conversions' => ['thumb', 'card']]]]);
        $this->postJson("/api/v1/admin/categories/{$category->id}/media/banner", ['image' => UploadedFile::fake()->image('b.jpg', 1920, 640)])
            ->assertOk()->assertJsonStructure(['data' => ['banner' => ['conversions' => ['banner', 'banner_sm']]]]);
        $this->postJson("/api/v1/admin/categories/{$category->id}/media/other", ['image' => UploadedFile::fake()->image('b.jpg', 1920, 640)])
            ->assertNotFound();

        $this->deleteJson("/api/v1/admin/categories/{$category->id}/media/image")->assertNoContent();
        $this->assertNull($category->fresh()->getFirstMedia('image'));
    }

    public function test_storefront_tree_hides_switched_off_and_follows_language(): void
    {
        $top = Category::create(['name' => ['az' => 'Buketlər', 'ru' => 'Букеты'], 'show_on_home' => true, 'icon' => 'flower']);
        Category::create(['name' => ['az' => 'Gül buketləri'], 'parent_id' => $top->id]);
        Category::create(['name' => ['az' => 'Gizli'], 'parent_id' => $top->id, 'is_active' => false]);
        $off = Category::create(['name' => ['az' => 'Söndürülüb'], 'is_active' => false]);
        Category::create(['name' => ['az' => 'Alt'], 'parent_id' => $off->id]);
        Category::create(['name' => ['az' => 'Bitkilər']]);

        $this->getJson('/api/v1/store/categories?locale=ru')->assertOk()
            ->assertJsonPath('data.*.name', ['Букеты', 'Bitkilər'])
            ->assertJsonPath('data.0.path', '/ru/catalog/bukety')
            ->assertJsonPath('data.0.icon', 'flower')
            // Russian missing: the Azerbaijani name.
            ->assertJsonPath('data.0.children.*.name', ['Gül buketləri']);

        $this->getJson('/api/v1/store/categories?home=1')->assertOk()
            ->assertJsonCount(1, 'data')->assertJsonMissingPath('data.0.children');

        // A change shows at once (the cache is dropped on save).
        $top->update(['is_active' => false]);
        $this->getJson('/api/v1/store/categories')->assertJsonPath('data.*.name', ['Bitkilər']);
    }

    public function test_storefront_page_with_seo_and_redirects(): void
    {
        $top = Category::create(['name' => ['az' => 'Buketlər', 'ru' => 'Букеты']]);
        $roses = Category::create(['name' => ['az' => 'Güllər', 'ru' => 'Розы'], 'parent_id' => $top->id, 'description' => ['az' => 'Təzə güllər']]);
        $roses->saveSeo(['title' => ['ru' => 'Розы с доставкой по Баку']]);

        $this->getJson('/api/v1/store/categories/rozy?locale=ru')->assertOk()
            ->assertJsonPath('data.name', 'Розы')
            ->assertJsonPath('data.description', 'Təzə güllər')
            ->assertJsonPath('data.seo.title', 'Розы с доставкой по Баку')
            ->assertJsonPath('data.seo.alternates.az', 'http://localhost:3000/az/catalog/guller')
            ->assertJsonPath('data.breadcrumbs.1.name', 'Букеты')
            ->assertJsonPath('data.json_ld.@type', 'BreadcrumbList');

        // The Azerbaijani slug under /ru: to the Russian one.
        $this->getJson('/api/v1/store/categories/guller?locale=ru')->assertStatus(301)
            ->assertJsonPath('redirect.path', '/ru/catalog/rozy');

        $roses->update(['slug' => ['az' => 'qizil-guller', 'ru' => 'rozy']]);
        $this->getJson('/api/v1/store/categories/guller?locale=az')->assertStatus(301)
            ->assertJsonPath('redirect.path', '/az/catalog/qizil-guller');

        $this->getJson('/api/v1/store/categories/nothing?locale=az')->assertNotFound();
        $top->update(['is_active' => false]);
        $this->getJson('/api/v1/store/categories/rozy?locale=ru')->assertNotFound();
    }

    public function test_sitemap_lists_visible_indexable_categories(): void
    {
        Category::create(['name' => ['az' => 'Güllər', 'ru' => 'Розы']]);
        Category::create(['name' => ['az' => 'Gizli'], 'is_active' => false]);
        Category::create(['name' => ['az' => 'Bağlı']])->saveSeo(['noindex' => true]);

        $xml = $this->get('/api/v1/store/sitemap.xml')->assertOk()->getContent();
        $this->assertStringContainsString('http://localhost:3000/ru/catalog/rozy', $xml);
        $this->assertStringContainsString('hreflang="az" href="http://localhost:3000/az/catalog/guller"', $xml);
        $this->assertStringNotContainsString('gizli', $xml);
        $this->assertStringNotContainsString('bagli', $xml);
    }

    public function test_a_category_is_shown_with_its_children_counted(): void
    {
        $this->actingAsStaff(Permission::CategoriesView);
        $roses = Category::create(['name' => ['az' => 'Güllər']]);
        Category::create(['name' => ['az' => 'Qırmızı'], 'parent_id' => $roses->id]);

        $this->getJson("/api/v1/admin/categories/{$roses->id}")->assertOk()->assertJsonPath('data.name.az', 'Güllər')->assertJsonPath('data.children_count', 1);
        $this->getJson('/api/v1/admin/categories/999999')->assertNotFound();
    }
}
