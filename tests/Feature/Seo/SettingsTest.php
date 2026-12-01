<?php

namespace Tests\Feature\Seo;

use App\Enums\Permission;
use App\Models\Setting;
use App\Support\SiteSettings;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class SettingsTest extends TestCase
{
    use RefreshDatabase;

    public function test_settings_need_permission(): void
    {
        $this->actingAsStaff(Permission::UsersView);

        $this->getJson('/api/v1/admin/settings')->assertForbidden();
        $this->patchJson('/api/v1/admin/settings', ['shop' => ['phone' => '+994501234567']])->assertForbidden();
    }

    public function test_defaults_then_partial_update_with_empty_translations_dropped(): void
    {
        $this->actingAsStaff(Permission::SettingsManage);

        $this->getJson('/api/v1/admin/settings')->assertOk()
            ->assertJsonPath('data.shop.name.az', 'My Flowers')
            ->assertJsonPath('data.seo.title_template.az', '%s — My Flowers');

        $this->patchJson('/api/v1/admin/settings', [
            'shop' => ['phone' => '+994501234567', 'address' => ['az' => 'Bakı, Nizami küç. 10', 'ru' => '']],
            'seo' => ['home_title' => ['az' => 'Bakıda gül çatdırılması', 'ru' => 'Доставка цветов в Баку']],
        ])->assertOk()
            ->assertJsonPath('data.shop.phone', '+994501234567')
            ->assertJsonPath('data.shop.address', ['az' => 'Bakı, Nizami küç. 10'])
            // Untouched fields keep their values.
            ->assertJsonPath('data.shop.name.az', 'My Flowers')
            ->assertJsonPath('data.seo.title_template.az', '%s — My Flowers');

        $this->assertDatabaseHas('activity_log', ['subject_type' => 'setting', 'description' => 'settings']);
    }

    public function test_validation_az_required_phone_and_title_placeholder(): void
    {
        $this->actingAsSuperAdmin();

        $this->patchJson('/api/v1/admin/settings', [
            'shop' => ['name' => ['az' => '', 'ru' => 'Лала'], 'phone' => '0501234567', 'instagram' => 'https://instagram.com/x'],
            'seo' => ['title_template' => ['az' => 'My Flowers']],
        ])->assertUnprocessable()->assertJsonValidationErrors([
            'shop.name.az', 'shop.phone', 'shop.instagram', 'seo.title_template.az',
        ]);
    }

    public function test_share_image_is_cropped_for_social_networks(): void
    {
        Storage::fake('public');
        $this->actingAsSuperAdmin();

        $this->post('/api/v1/admin/settings/og-image', ['image' => UploadedFile::fake()->image('cover.jpg', 1600, 1000)], ['Accept' => 'application/json'])
            ->assertOk()
            ->assertJsonPath('data.og_image.name', 'cover.jpg')
            ->assertJsonStructure(['data' => ['og_image' => ['url', 'conversions' => ['og']]]]);

        $this->post('/api/v1/admin/settings/og-image', ['image' => UploadedFile::fake()->image('tiny.jpg', 100, 100)], ['Accept' => 'application/json'])
            ->assertUnprocessable()->assertJsonValidationErrors('image');

        $this->deleteJson('/api/v1/admin/settings/og-image')->assertNoContent();
        $this->getJson('/api/v1/admin/settings')->assertJsonPath('data.og_image', null);
    }

    public function test_logo_upload_goes_to_the_storefront_and_the_panel(): void
    {
        Storage::fake('public');
        config(['app.name' => 'My Flowers']);
        $this->getJson('/api/v1/admin/brand')->assertOk()
            ->assertJsonPath('data.name', 'My Flowers')
            ->assertJsonPath('data.logo', null);
        $this->getJson('/api/v1/store/site')->assertJsonPath('data.brand.logo', null);

        $this->actingAsStaff(Permission::UsersView);
        $this->post('/api/v1/admin/settings/logo', ['image' => UploadedFile::fake()->image('logo.png', 2000, 600)], ['Accept' => 'application/json'])
            ->assertForbidden();

        $this->actingAsSuperAdmin();
        $this->post('/api/v1/admin/settings/logo', ['image' => UploadedFile::fake()->image('logo.png', 2000, 600)], ['Accept' => 'application/json'])
            ->assertOk()
            ->assertJsonPath('data.logo.name', 'logo.png')
            ->assertJsonStructure(['data' => ['logo' => ['url', 'conversions' => ['site']]]]);
        $this->post('/api/v1/admin/settings/logo', ['image' => UploadedFile::fake()->image('tiny.png', 100, 30)], ['Accept' => 'application/json'])
            ->assertUnprocessable()->assertJsonValidationErrors('image');

        // Shrunk to fit 1600×400 with its proportions, and the size goes with it.
        $logo = $this->getJson('/api/v1/store/site')->json('data.brand.logo');
        $this->assertSame([1333, 400], [$logo['width'], $logo['height']]);
        $this->assertStringEndsWith('.webp', $logo['url']);
        $this->getJson('/api/v1/admin/brand')->assertJsonPath('data.logo.url', $logo['url']);

        $this->deleteJson('/api/v1/admin/settings/logo')->assertNoContent();
        $this->getJson('/api/v1/admin/brand')->assertJsonPath('data.logo', null);
    }

    public function test_the_icon_upload_goes_to_the_storefront_and_the_panel_in_its_sizes(): void
    {
        Storage::fake('public');
        $this->getJson('/api/v1/admin/brand')->assertJsonPath('data.favicon', null);
        $this->getJson('/api/v1/store/site')->assertJsonPath('data.brand.favicon', null);

        $this->actingAsStaff(Permission::UsersView);
        $this->post('/api/v1/admin/settings/favicon', ['image' => UploadedFile::fake()->image('icon.png', 512, 512)], ['Accept' => 'application/json'])->assertForbidden();

        $this->actingAsSuperAdmin();
        $this->post('/api/v1/admin/settings/favicon', ['image' => UploadedFile::fake()->image('small.png', 64, 64)], ['Accept' => 'application/json'])
            ->assertUnprocessable()->assertJsonValidationErrors('image');
        // Not square: cut from the middle.
        $this->post('/api/v1/admin/settings/favicon', ['image' => UploadedFile::fake()->image('icon.png', 800, 500)], ['Accept' => 'application/json'])
            ->assertOk()->assertJsonStructure(['data' => ['favicon' => ['url', 'conversions' => ['small', 'icon', 'apple']]]]);

        $favicon = $this->getJson('/api/v1/store/site')->json('data.brand.favicon');
        $this->getJson('/api/v1/admin/brand')->assertJsonPath('data.favicon', $favicon);
        foreach (['small' => 48, 'icon' => 192, 'apple' => 180] as $size => $px) {
            $this->assertStringEndsWith('.png', $favicon[$size]);
            $path = Storage::disk('public')->path(str($favicon[$size])->after('/storage/')->toString());
            $this->assertSame([$px, $px], array_slice(getimagesize($path), 0, 2));
        }

        $this->deleteJson('/api/v1/admin/settings/favicon')->assertNoContent();
        $this->getJson('/api/v1/store/site')->assertJsonPath('data.brand.favicon', null);
    }

    public function test_accent_colour(): void
    {
        $this->getJson('/api/v1/store/site')
            ->assertJsonPath('data.brand.accent', '#E0195F')
            ->assertJsonPath('data.brand.accent_ink', '#FFFFFF');

        $this->actingAsSuperAdmin();
        $this->patchJson('/api/v1/admin/settings', ['brand' => ['accent_color' => 'red']])
            ->assertUnprocessable()->assertJsonValidationErrors('brand.accent_color');
        $this->patchJson('/api/v1/admin/settings', ['brand' => ['accent_color' => '#ffd60a']])
            ->assertOk()->assertJsonPath('data.brand.accent_color', '#FFD60A');

        $this->getJson('/api/v1/store/site')
            ->assertJsonPath('data.brand.accent', '#FFD60A')
            ->assertJsonPath('data.brand.accent_ink', '#1F1F1F');
    }

    public function test_storefront_gets_texts_in_its_language_with_azerbaijani_fallback(): void
    {
        $this->actingAsSuperAdmin();
        $this->patchJson('/api/v1/admin/settings', [
            'shop' => ['name' => ['az' => 'Lalə', 'ru' => 'Лала'], 'address' => ['az' => 'Bakı'], 'instagram' => 'flowers.baku'],
        ])->assertOk();

        $this->getJson('/api/v1/store/site?locale=ru')->assertOk()
            ->assertJsonPath('data.shop.name', 'Лала')
            ->assertJsonPath('data.shop.address', 'Bakı')
            ->assertJsonPath('data.seo.home_title', 'Лала')
            ->assertJsonPath('data.seo.home_description', fn ($text) => str_starts_with($text, 'Доставка цветов по Баку — Лала'))
            ->assertJsonPath('data.seo.alternates.az', 'http://localhost:3000/az')
            ->assertJsonPath('data.json_ld.@type', 'Florist')
            ->assertJsonPath('data.json_ld.sameAs.0', 'https://instagram.com/flowers.baku');

        $this->getJson('/api/v1/store/site')->assertJsonPath('data.locale', 'az')->assertJsonPath('data.shop.name', 'Lalə');
    }

    public function test_counters_and_verification_codes_taken_from_whatever_was_pasted(): void
    {
        $this->actingAsStaff(Permission::SettingsManage);

        // The owner pastes what the service showed: a whole snippet or meta tag; the id is kept.
        $this->patchJson('/api/v1/admin/settings', ['tracking' => [
            'google_analytics' => "<script async src=\"https://www.googletagmanager.com/gtag/js?id=G-AB12CD34EF\"></script>\n<script>gtag('config', 'G-AB12CD34EF');</script>",
            'google_tag_manager' => ' gtm-k9x8z7 ',
            'google_verification' => '<meta name="google-site-verification" content="aBcD_eFgH-1234567890xyz" />',
            'yandex_metrika' => "ym(98765432, 'init', {clickmap:true});",
            'yandex_verification' => '0a1b2c3d4e5f6789',
            'meta_pixel' => "fbq('init', '1234567890123456');",
            'meta_verification' => '<meta name="facebook-domain-verification" content="abc123def456ghi789" />',
            'bing_verification' => null,
        ]])->assertOk()
            ->assertJsonPath('data.tracking.google_analytics', 'G-AB12CD34EF')
            ->assertJsonPath('data.tracking.google_tag_manager', 'GTM-K9X8Z7')
            ->assertJsonPath('data.tracking.google_verification', 'aBcD_eFgH-1234567890xyz')
            ->assertJsonPath('data.tracking.yandex_metrika', '98765432')
            ->assertJsonPath('data.tracking.meta_pixel', '1234567890123456')
            ->assertJsonPath('data.tracking.meta_verification', 'abc123def456ghi789');

        // Nothing like an id, or code of its own: refused (the site never runs pasted code).
        $this->patchJson('/api/v1/admin/settings', ['tracking' => [
            'google_analytics' => 'UA-12345-1',
            'google_verification' => '"><script>alert(1)</script>',
            'yandex_metrika' => '<script src="https://evil.az/x.js"></script>',
        ]])->assertJsonValidationErrors(['tracking.google_analytics', 'tracking.google_verification', 'tracking.yandex_metrika']);

        // The storefront gets only what is set.
        $tracking = $this->getJson('/api/v1/store/site?locale=ru')->assertOk()->json('data.tracking');
        $this->assertSame('G-AB12CD34EF', $tracking['google_analytics']);
        $this->assertArrayNotHasKey('bing_verification', $tracking);
    }

    public function test_sitemap_lists_each_page_per_language_with_hreflang(): void
    {
        $xml = $this->get('/api/v1/store/sitemap.xml')->assertOk()
            ->assertHeader('Content-Type', 'application/xml; charset=UTF-8')
            ->getContent();

        $this->assertStringContainsString('<loc>http://localhost:3000/az</loc>', $xml);
        $this->assertStringContainsString('<loc>http://localhost:3000/ru</loc>', $xml);
        $this->assertStringContainsString('hreflang="ru" href="http://localhost:3000/ru"', $xml);
    }

    public function test_announcement_bar(): void
    {
        $this->actingAsStaff(Permission::SettingsManage);

        // Ready-made defaults the owner only has to switch on.
        $this->getJson('/api/v1/admin/settings')->assertOk()
            ->assertJsonPath('data.marketing.announcement_enabled', false);
        $this->getJson('/api/v1/store/site?locale=ru')->assertJsonPath('data.announcement', null);

        $this->patchJson('/api/v1/admin/settings', ['marketing' => [
            'announcement_enabled' => true,
            'announcement_text' => ['az' => 'Bayram endirimi!', 'ru' => ''],
            'announcement_link' => '/az/catalog/guller',
            'announcement_color' => '#1f9d55',
        ]])->assertOk();

        $this->getJson('/api/v1/store/site?locale=ru')
            // No Russian text: the Azerbaijani one.
            ->assertJsonPath('data.announcement', ['text' => 'Bayram endirimi!', 'link' => '/az/catalog/guller', 'color' => '#1F9D55', 'text_color' => '#FFFFFF']);

        // Any colour; the text on it is whichever of black and white reads better.
        $this->patchJson('/api/v1/admin/settings', ['marketing' => ['announcement_color' => '#F6E7A1']])->assertOk();
        $this->getJson('/api/v1/store/site')->assertJsonPath('data.announcement.text_color', '#1F1F1F');

        $this->patchJson('/api/v1/admin/settings', ['marketing' => [
            'announcement_link' => 'javascript:alert(1)',
            'announcement_color' => 'red',
        ]])->assertJsonValidationErrors(['marketing.announcement_link', 'marketing.announcement_color']);

        $this->assertDatabaseHas('activity_log', ['description' => 'settings']);
    }

    public function test_the_note_under_flowers_prices_comes_in_the_sites_language_and_goes_when_emptied(): void
    {
        $this->actingAsStaff(Permission::SettingsManage);
        $this->assertStringStartsWith('Каждый букет собирается вручную', $this->getJson('/api/v1/store/site?locale=ru')->json('data.photo_note'));
        $this->assertStringStartsWith('Hər buket əl ilə yığılır', $this->getJson('/api/v1/store/site?locale=az')->json('data.photo_note'));

        $this->patchJson('/api/v1/admin/settings', ['marketing' => ['photo_note' => ['az' => str_repeat('a', 301)]]])->assertJsonValidationErrors('marketing.photo_note.az');
        $this->patchJson('/api/v1/admin/settings', ['marketing' => ['photo_note' => ['az' => '', 'ru' => '']]])->assertOk();
        $this->getJson('/api/v1/store/site?locale=ru')->assertJsonPath('data.photo_note', null);
    }

    public function test_any_write_of_a_setting_clears_the_cache(): void
    {
        $settings = app(SiteSettings::class);
        $before = $settings->group('marketing')['announcement_color'];

        // Not through the settings page: the row itself, as a migration or tinker would.
        Setting::query()->updateOrCreate(['key' => 'marketing'], ['value' => ['announcement_color' => '#123456']]);
        $this->assertSame('#123456', $settings->group('marketing')['announcement_color']);

        Setting::query()->where('key', 'marketing')->first()->delete();
        $this->assertSame($before, $settings->group('marketing')['announcement_color']);
    }
}
