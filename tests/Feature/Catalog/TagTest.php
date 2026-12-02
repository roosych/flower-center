<?php

namespace Tests\Feature\Catalog;

use App\Enums\Permission;
use App\Enums\TagType;
use App\Models\Tag;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class TagTest extends TestCase
{
    use RefreshDatabase;

    private const ALL = [Permission::TagsView, Permission::TagsCreate, Permission::TagsUpdate, Permission::TagsDelete];

    public function test_tags_need_permission(): void
    {
        $this->actingAsStaff(Permission::CategoriesView);

        $this->getJson('/api/v1/admin/tags')->assertForbidden();
    }

    public function test_create_per_kind_with_its_own_address_and_kind_is_fixed(): void
    {
        $this->actingAsStaff(...self::ALL);

        $occasion = $this->postJson('/api/v1/admin/tags', ['type' => 'occasion', 'name' => ['az' => 'Ad günü', 'ru' => 'День рождения'], 'icon' => 'cake'])
            ->assertCreated()
            ->assertJsonPath('data.slug', ['az' => 'ad-gunu', 'ru' => 'den-rozhdeniya'])
            ->assertJsonPath('data.urls.ru', 'http://localhost:3000/ru/occasion/den-rozhdeniya')
            ->json('data.id');
        $this->postJson('/api/v1/admin/tags', ['type' => 'recipient', 'name' => ['az' => 'Anaya', 'ru' => 'Маме']])
            ->assertCreated()->assertJsonPath('data.urls.az', 'http://localhost:3000/az/for/anaya');

        $this->postJson('/api/v1/admin/tags', ['type' => 'holiday', 'name' => ['az' => 'X']])->assertJsonValidationErrors('type');
        $this->patchJson("/api/v1/admin/tags/{$occasion}", ['type' => 'recipient'])->assertJsonValidationErrors('type');

        $this->getJson('/api/v1/admin/tags?type=recipient')->assertOk()->assertJsonCount(1, 'data');
    }

    public function test_reorder_within_kind(): void
    {
        $this->actingAsStaff(...self::ALL);
        $a = Tag::create(['type' => TagType::Occasion, 'name' => ['az' => 'A']]);
        $b = Tag::create(['type' => TagType::Occasion, 'name' => ['az' => 'B']]);
        $mom = Tag::create(['type' => TagType::Recipient, 'name' => ['az' => 'Ana']]);
        $this->assertSame(1, $mom->position);

        $this->postJson('/api/v1/admin/tags/reorder', ['type' => 'occasion', 'ids' => [$b->id, $a->id]])->assertNoContent();
        $this->getJson('/api/v1/admin/tags?type=occasion')->assertJsonPath('data.*.id', [$b->id, $a->id]);
        // The other kind's tag does not belong to this list.
        $this->postJson('/api/v1/admin/tags/reorder', ['type' => 'occasion', 'ids' => [$a->id, $b->id, $mom->id]])->assertUnprocessable();
    }

    public function test_storefront_groups_pages_and_redirects(): void
    {
        $birthday = Tag::create(['type' => TagType::Occasion, 'name' => ['az' => 'Ad günü', 'ru' => 'День рождения'], 'show_on_home' => true]);
        Tag::create(['type' => TagType::Occasion, 'name' => ['az' => 'Gizli'], 'is_active' => false]);
        Tag::create(['type' => TagType::Recipient, 'name' => ['az' => 'Anaya', 'ru' => 'Маме']]);

        $this->getJson('/api/v1/store/tags?locale=ru')->assertOk()
            ->assertJsonPath('data.occasion.*.name', ['День рождения'])
            ->assertJsonPath('data.recipient.0.path', '/ru/for/mame');
        $this->getJson('/api/v1/store/tags?type=recipient&home=1')->assertOk()->assertJsonCount(0, 'data');

        $this->getJson('/api/v1/store/tags/den-rozhdeniya?locale=ru')->assertOk()
            ->assertJsonPath('data.type', 'occasion')
            ->assertJsonPath('data.seo.alternates.az', 'http://localhost:3000/az/occasion/ad-gunu');

        $birthday->update(['slug' => ['az' => 'dogum-gunu', 'ru' => 'den-rozhdeniya']]);
        $this->getJson('/api/v1/store/tags/ad-gunu?locale=az')->assertStatus(301)->assertJsonPath('redirect.path', '/az/occasion/dogum-gunu');

        $xml = $this->get('/api/v1/store/sitemap.xml')->getContent();
        $this->assertStringContainsString('/ru/occasion/den-rozhdeniya', $xml);
        $this->assertStringNotContainsString('gizli', $xml);
    }

    public function test_a_tag_is_shown_pictured_and_removed_from_the_site(): void
    {
        Storage::fake('public');
        $this->actingAsStaff(...self::ALL);
        $tag = Tag::create(['type' => TagType::Occasion, 'name' => ['az' => 'Ad günü']]);

        $this->getJson("/api/v1/admin/tags/{$tag->id}")->assertOk()->assertJsonPath('data.name.az', 'Ad günü');

        $this->postJson("/api/v1/admin/tags/{$tag->id}/media/image", ['image' => UploadedFile::fake()->image('a.jpg', 200, 200)])->assertOk()
            ->assertJsonStructure(['data' => ['image' => ['conversions' => ['thumb', 'card']]]]);
        $this->postJson("/api/v1/admin/tags/{$tag->id}/media/image", ['image' => UploadedFile::fake()->create('a.php', 1, 'application/x-php')])->assertJsonValidationErrors('image');
        $this->deleteJson("/api/v1/admin/tags/{$tag->id}/media/image")->assertNoContent();
        $this->assertNull($tag->fresh()->getFirstMedia('image'));

        $this->getJson('/api/v1/store/tags/ad-gunu?locale=az')->assertOk();
        $this->deleteJson("/api/v1/admin/tags/{$tag->id}")->assertNoContent();
        $this->getJson('/api/v1/store/tags/ad-gunu?locale=az')->assertNotFound();
    }
}
