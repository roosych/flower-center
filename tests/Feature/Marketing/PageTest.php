<?php

namespace Tests\Feature\Marketing;

use App\Enums\Permission;
use App\Models\Page;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PageTest extends TestCase
{
    use RefreshDatabase;

    public function test_the_drafts_come_switched_off(): void
    {
        $this->assertSame(5, Page::query()->count());
        $this->assertSame(0, Page::query()->visible()->count());
        $this->getJson('/api/v1/store/site?locale=ru')->assertOk()->assertJsonPath('data.pages', []);
        $this->getJson('/api/v1/store/pages/dostavka-i-oplata?locale=ru')->assertNotFound();
    }

    public function test_pages_need_their_permission(): void
    {
        $this->actingAsStaff(Permission::StoriesManage);
        $this->getJson('/api/v1/admin/pages')->assertForbidden();
        $this->postJson('/api/v1/admin/pages', ['name' => ['az' => 'X']])->assertForbidden();
    }

    public function test_a_page_on_the_site_and_in_the_footer(): void
    {
        $this->actingAsStaff(Permission::PagesManage);
        Page::query()->delete();

        $page = $this->postJson('/api/v1/admin/pages', [
            'name' => ['az' => 'Haqqımızda', 'ru' => 'О магазине'],
            'body' => ['az' => "## Biz\n\nGül satırıq.", 'ru' => "## Мы\n\nПродаём **цветы**, см. [каталог](/ru/catalog)."],
            'is_active' => true,
        ])->assertCreated()
            ->assertJsonPath('data.slug', ['az' => 'haqqimizda', 'ru' => 'o-magazine'])
            ->assertJsonPath('data.urls.ru', fn ($url) => str_ends_with($url, '/ru/info/o-magazine'))
            ->json('data');

        $this->getJson('/api/v1/store/site?locale=ru')->assertJsonPath('data.pages', [['name' => 'О магазине', 'path' => '/ru/info/o-magazine']]);
        $this->getJson('/api/v1/store/pages/o-magazine?locale=ru')->assertOk()
            ->assertJsonPath('data.body', "## Мы\n\nПродаём **цветы**, см. [каталог](/ru/catalog).")
            ->assertJsonPath('data.seo.title', 'О магазине')
            ->assertJsonPath('data.seo.description', 'Мы Продаём цветы, см. каталог.');
        // The other language's slug under /ru: to its own.
        $this->getJson('/api/v1/store/pages/haqqimizda?locale=ru')->assertStatus(301)->assertJsonPath('redirect.path', '/ru/info/o-magazine');
        $this->get('/api/v1/store/sitemap.xml')->assertSee('/ru/info/o-magazine', false);

        // A new address: the old one redirects; switched off, the footer forgets it.
        $this->patchJson("/api/v1/admin/pages/{$page['id']}", ['slug' => ['ru' => 'O nas']])->assertOk()->assertJsonPath('data.slug.ru', 'o-nas');
        $this->getJson('/api/v1/store/pages/o-magazine?locale=ru')->assertStatus(301)->assertJsonPath('redirect.path', '/ru/info/o-nas');
        $this->patchJson("/api/v1/admin/pages/{$page['id']}", ['is_active' => false])->assertOk();
        $this->getJson('/api/v1/store/site?locale=az')->assertJsonPath('data.pages', []);
        $this->getJson('/api/v1/store/pages/o-nas?locale=ru')->assertNotFound();
    }

    public function test_the_footer_follows_the_order(): void
    {
        $this->actingAsStaff(Permission::PagesManage);
        Page::query()->update(['is_active' => true]);
        $ids = Page::query()->orderBy('position')->pluck('id')->reverse()->values()->all();

        $this->getJson('/api/v1/store/site?locale=ru')->assertJsonPath('data.pages.0.name', 'Доставка и оплата');
        $this->postJson('/api/v1/admin/pages/reorder', ['ids' => $ids])->assertNoContent();
        $this->getJson('/api/v1/store/site?locale=ru')->assertJsonPath('data.pages.0.name', 'Условия заказа');
    }

    public function test_a_page_is_shown_and_removed_from_the_site_and_footer(): void
    {
        $this->actingAsStaff(Permission::PagesManage);
        $page = Page::query()->first();
        $page->update(['is_active' => true]);
        $slug = $page->getTranslation('slug', 'az');

        $this->getJson("/api/v1/admin/pages/{$page->id}")->assertOk()->assertJsonPath('data.id', $page->id);
        $this->getJson("/api/v1/store/pages/{$slug}?locale=az")->assertOk();

        $this->deleteJson("/api/v1/admin/pages/{$page->id}")->assertNoContent();
        $this->getJson("/api/v1/store/pages/{$slug}?locale=az")->assertNotFound();
        $this->assertNotContains($page->id, array_column($this->getJson('/api/v1/store/site?locale=az')->json('data.pages') ?? [], 'id'));
    }
}
