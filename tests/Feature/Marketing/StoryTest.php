<?php

namespace Tests\Feature\Marketing;

use App\Enums\Permission;
use App\Models\Story;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class StoryTest extends TestCase
{
    use RefreshDatabase;

    public function test_the_promises_became_the_first_story(): void
    {
        $this->getJson('/api/v1/store/stories?locale=ru')->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.title', 'Почему мы')
            ->assertJsonPath('data.0.slides.0.title', 'Доставка от 3 часов')
            ->assertJsonPath('data.0.slides.0.button', null);
    }

    public function test_stories_need_their_permission(): void
    {
        $this->actingAsStaff(Permission::SettingsManage);
        $this->getJson('/api/v1/admin/stories')->assertForbidden();
        $this->postJson('/api/v1/admin/stories', ['title' => ['az' => 'X']])->assertForbidden();
    }

    public function test_a_story_with_slides_photo_button_and_order(): void
    {
        Storage::fake('public');
        $this->actingAsStaff(Permission::StoriesManage);
        Story::query()->delete();

        // On from the start, and the answer says so (the panel shows the switch from it).
        $story = $this->postJson('/api/v1/admin/stories', ['title' => ['az' => 'Paketlər', 'ru' => 'Цветы пачками']])->assertCreated()
            ->assertJsonPath('data.is_active', true)->json('data');
        // No slides yet: not on the site.
        $this->getJson('/api/v1/store/stories')->assertJsonCount(0, 'data');

        $first = $this->postJson("/api/v1/admin/stories/{$story['id']}/slides", [
            'title' => ['az' => 'Bu nədir?', 'ru' => 'Что это такое?'],
            'text' => ['az' => 'Bir sortun paketi'],
            'button_text' => ['az' => 'Sifariş et', 'ru' => 'Заказать'],
            'button_url' => '/az/catalog/paketler',
            'background' => '#222222',
        ])->assertCreated()->json('data');
        $second = $this->postJson("/api/v1/admin/stories/{$story['id']}/slides", ['title' => ['az' => 'İkinci']])->assertCreated()->json('data');

        $this->post("/api/v1/admin/stories/{$story['id']}/slides/{$first['id']}/photo", ['image' => UploadedFile::fake()->image('a.jpg', 1080, 1920)], ['Accept' => 'application/json'])
            ->assertOk()->assertJsonPath('data.photo.conversions.story', fn ($url) => str_contains($url, 'story'));

        // Any size and shape: the site cuts it to fill the slide.
        $this->post("/api/v1/admin/stories/{$story['id']}/slides/{$second['id']}/photo", ['image' => UploadedFile::fake()->image('b.jpg', 400, 300)], ['Accept' => 'application/json'])
            ->assertOk();

        $this->postJson("/api/v1/admin/stories/{$story['id']}/slides/reorder", ['ids' => [$second['id'], $first['id']]])->assertNoContent();
        $this->postJson("/api/v1/admin/stories/{$story['id']}/slides/reorder", ['ids' => [$first['id']]])->assertJsonValidationErrors('ids');

        $this->getJson('/api/v1/store/stories?locale=ru')->assertOk()
            ->assertJsonPath('data.0.title', 'Цветы пачками')
            ->assertJsonPath('data.0.slides.0.title', 'İkinci')
            ->assertJsonPath('data.0.slides.1.title', 'Что это такое?')
            // No Russian text: the Azerbaijani one; the link follows the visitor's language; white on dark.
            ->assertJsonPath('data.0.slides.1.text', 'Bir sortun paketi')
            ->assertJsonPath('data.0.slides.1.button', ['text' => 'Заказать', 'url' => '/ru/catalog/paketler'])
            ->assertJsonPath('data.0.slides.1.text_color', '#FFFFFF')
            ->assertJsonPath('data.0.slides.1.photo', fn ($url) => str_contains($url, 'story'))
            // No picture of its own: the tile shows the first slide's photo.
            ->assertJsonPath('data.0.cover', fn ($url) => str_contains($url, 'b-tile'));

        // Its own picture for the tile, whatever the slides; removed, the first slide's photo again.
        $this->post("/api/v1/admin/stories/{$story['id']}/cover", ['image' => UploadedFile::fake()->image('c.jpg', 800, 600)], ['Accept' => 'application/json'])
            ->assertOk()->assertJsonPath('data.cover_image.conversions.tile', fn ($url) => str_contains($url, 'tile'));
        $own = $this->getJson('/api/v1/store/stories?locale=ru')->json('data.0.cover');
        $this->assertStringContainsString('c-tile', $own);

        $this->deleteJson("/api/v1/admin/stories/{$story['id']}/cover")->assertNoContent();
        $this->assertStringContainsString('b-tile', $this->getJson('/api/v1/store/stories?locale=ru')->json('data.0.cover'));
    }

    public function test_a_button_needs_its_text_and_a_safe_link(): void
    {
        $this->actingAsStaff(Permission::StoriesManage);
        $story = Story::query()->first();

        $this->postJson("/api/v1/admin/stories/{$story->id}/slides", ['button_url' => 'javascript:alert(1)'])
            ->assertJsonValidationErrors(['button_url', 'button_text.az']);
        $this->postJson("/api/v1/admin/stories/{$story->id}/slides", ['button_text' => ['az' => 'Bax']])
            ->assertJsonValidationErrors('button_url');

        // Looks like a path, leads to another site: refused. Our paths and full addresses pass.
        foreach (['//evil.az/ru', '/\\evil.az'] as $away) {
            $this->postJson("/api/v1/admin/stories/{$story->id}/slides", ['button_text' => ['az' => 'Bax'], 'button_url' => $away])
                ->assertJsonValidationErrors('button_url');
        }
        foreach (['/ru/catalog/paketler', 'https://instagram.com/flowers.baku'] as $fine) {
            $this->postJson("/api/v1/admin/stories/{$story->id}/slides", ['button_text' => ['az' => 'Bax'], 'button_url' => $fine])->assertCreated();
        }
        $this->actingAsStaff(Permission::SettingsManage);
        $this->patchJson('/api/v1/admin/settings', ['marketing' => ['announcement_link' => '//evil.az']])->assertJsonValidationErrors('marketing.announcement_link');
    }

    public function test_shown_only_on_its_days_and_while_switched_on(): void
    {
        $this->actingAsStaff(Permission::StoriesManage);
        $story = Story::query()->first();
        // 23:30 in Baku on the 7th is still the 7th there, the 8th nowhere yet.
        $this->travelTo(CarbonImmutable::parse('2026-03-07 19:30:00', 'UTC'));

        $this->patchJson("/api/v1/admin/stories/{$story->id}", ['starts_on' => '2026-03-08', 'ends_on' => '2026-03-08'])->assertOk();
        $this->getJson('/api/v1/store/stories')->assertJsonCount(0, 'data');
        $this->travelTo(CarbonImmutable::parse('2026-03-07 20:30:00', 'UTC'));
        $this->getJson('/api/v1/store/stories')->assertJsonCount(1, 'data');

        $this->patchJson("/api/v1/admin/stories/{$story->id}", ['is_active' => false])->assertOk();
        $this->getJson('/api/v1/store/stories')->assertJsonCount(0, 'data');

        $this->patchJson("/api/v1/admin/stories/{$story->id}", ['starts_on' => '2026-03-09', 'ends_on' => '2026-03-08'])->assertJsonValidationErrors('ends_on');
    }

    public function test_deleting_a_story_takes_its_slides(): void
    {
        $this->actingAsStaff(Permission::StoriesManage);
        $story = Story::query()->first();

        $this->deleteJson("/api/v1/admin/stories/{$story->id}")->assertNoContent();
        $this->assertDatabaseCount('story_slides', 0);
    }

    public function test_the_days_hold_when_only_one_end_is_changed(): void
    {
        $this->actingAsStaff(Permission::StoriesManage);
        $story = Story::create(['title' => ['az' => 'Bayram'], 'starts_on' => '2026-12-01', 'ends_on' => '2026-12-10']);

        $this->patchJson("/api/v1/admin/stories/{$story->id}", ['starts_on' => '2026-12-20'])->assertJsonValidationErrors('ends_on');
        $this->patchJson("/api/v1/admin/stories/{$story->id}", ['ends_on' => '2026-11-20'])->assertJsonValidationErrors('ends_on');
        $this->patchJson("/api/v1/admin/stories/{$story->id}", ['starts_on' => '2026-12-05'])->assertOk();
        $this->patchJson("/api/v1/admin/stories/{$story->id}", ['ends_on' => null])->assertOk();
        $this->patchJson("/api/v1/admin/stories/{$story->id}", ['starts_on' => '2027-01-01'])->assertOk();
    }

    public function test_a_story_is_shown_ordered_and_its_slides_changed_only_through_it(): void
    {
        Storage::fake('public');
        $this->actingAsStaff(Permission::StoriesManage);
        Story::query()->delete();
        $a = Story::create(['title' => ['az' => 'A']]);
        $b = Story::create(['title' => ['az' => 'B']]);
        $slide = $a->slides()->create(['title' => ['az' => 'Bir']]);
        $slide->addMedia(UploadedFile::fake()->image('s.jpg', 400, 600))->toMediaCollection('photo');

        $this->getJson("/api/v1/admin/stories/{$a->id}")->assertOk()->assertJsonPath('data.title.az', 'A')->assertJsonPath('data.slides.0.id', $slide->id);

        $this->postJson('/api/v1/admin/stories/reorder', ['ids' => [$b->id, $a->id]])->assertNoContent();
        $this->getJson('/api/v1/admin/stories')->assertJsonPath('data.*.id', [$b->id, $a->id]);
        $this->postJson('/api/v1/admin/stories/reorder', ['ids' => [$a->id]])->assertJsonValidationErrors('ids');

        // Story B's address does not reach story A's slide.
        $this->patchJson("/api/v1/admin/stories/{$b->id}/slides/{$slide->id}", ['title' => ['az' => 'Oğru']])->assertNotFound();
        $this->deleteJson("/api/v1/admin/stories/{$b->id}/slides/{$slide->id}/photo")->assertNotFound();
        $this->deleteJson("/api/v1/admin/stories/{$b->id}/slides/{$slide->id}")->assertNotFound();
        $this->postJson("/api/v1/admin/stories/{$b->id}/slides/reorder", ['ids' => [$slide->id]])->assertJsonValidationErrors('ids');
        $this->assertSame('Bir', $slide->fresh()->getTranslation('title', 'az'));
        $this->assertNotNull($slide->fresh()->getFirstMedia('photo'));

        $this->patchJson("/api/v1/admin/stories/{$a->id}/slides/{$slide->id}", ['title' => ['az' => 'Yeni'], 'background' => '#FFAA00'])->assertOk()->assertJsonPath('data.title.az', 'Yeni');
        $this->patchJson("/api/v1/admin/stories/{$a->id}/slides/{$slide->id}", ['background' => 'red'])->assertJsonValidationErrors('background');
        $this->deleteJson("/api/v1/admin/stories/{$a->id}/slides/{$slide->id}/photo")->assertNoContent();
        $this->assertNull($slide->fresh()->getFirstMedia('photo'));
        $this->deleteJson("/api/v1/admin/stories/{$a->id}/slides/{$slide->id}")->assertNoContent();
        $this->assertDatabaseCount('story_slides', 0);
    }
}
