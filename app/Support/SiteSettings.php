<?php

namespace App\Support;

use App\Enums\Locale;
use App\Models\Setting;
use Illuminate\Support\Facades\Cache;

/**
 * The shop's settings with their defaults, cached until a Setting row is saved or deleted.
 *
 *  - shop: name, phone, whatsapp, email, instagram, address, working_hours: shown on the storefront and in JSON-LD;
 *  - seo: title_template ("%s — My Flowers"), home_title, home_description: the storefront's defaults;
 *  - tracking: counters and site verification for search engines and ad networks (ids and codes only, never code
 *    of its own: the storefront builds the snippets, and its CSP allows only these services);
 *  - brand: the storefront's accent colour (buttons, sale prices); the logo is a file on the "brand" row (logo());
 *  - marketing: the bar on top of every page (announcement); the note under a product's price that the bouquet is
 *    made by hand and may differ from its photo (photo_note; not on add-ons). The promises that were here became
 *    the first story (stories, 2026-11-27).
 * Texts are per language ({"az": …, "ru": …}). The shop's name and the title template are not written in the code:
 * until saved in the panel they come from APP_NAME (withName()), so a fresh install is named by its .env alone.
 */
class SiteSettings
{
    private const CACHE_KEY = 'site-settings';

    /** The cache follows the code: a release that adds a group or a field must not read a cache built without it. */
    private static function cacheKey(): string
    {
        return self::CACHE_KEY.'.'.substr(md5(serialize(self::DEFAULTS)), 0, 8);
    }

    public const DEFAULTS = [
        'shop' => [
            'name' => null,             // null: APP_NAME (withName())
            'phone' => null,
            'whatsapp' => null,
            'email' => null,
            'instagram' => null,
            'address' => null,
            'working_hours' => null,
            // Requisites for documents (delivery notes): the legal name, VÖEN, the bank account as free text.
            'legal_name' => null,
            'voen' => null,
            'bank' => null,
        ],
        'seo' => [
            'title_template' => null,   // null: "%s — " and the shop's name
            'home_title' => null,
            'home_description' => null,
        ],
        'tracking' => [
            'google_analytics' => null,     // G-XXXXXXX (GA4)
            'google_tag_manager' => null,   // GTM-XXXXXX
            'google_verification' => null,  // Search Console: the meta tag's content
            'yandex_metrika' => null,       // the counter's number
            'yandex_verification' => null,  // Yandex Webmaster
            'meta_pixel' => null,           // Facebook / Instagram ads pixel's number
            'meta_verification' => null,    // facebook-domain-verification
            'bing_verification' => null,    // msvalidate.01
        ],
        // Which channels messages go by (templates and the log are in their own tables).
        'messages' => [
            'sms_enabled' => false,
            'whatsapp_enabled' => false,
            'mail_enabled' => false,
            // Events the shop does not tell customers about (MessageEvent values). By default a customer hears only
            // that the order is placed, delivered or cancelled.
            'events_off' => ['order_confirmed', 'order_ready'],
        ],
        'brand' => [
            // Buttons, sale prices, "−N%" on the storefront; the text on buttons is black or white (Colors::textOn).
            'accent_color' => '#E0195F',
        ],
        'marketing' => [
            'announcement_enabled' => false,
            'announcement_text' => [
                'az' => 'Güllər 5 gün qalacaq! Yoxsa buketi dəyişəcəyik!',
                'ru' => 'Цветы простоят 5 дней! Или заменим букет!',
            ],
            // A storefront path ("/az/catalog/…") or a full address; null: the bar is not a link.
            'announcement_link' => null,
            // The bar's background, any colour (#RRGGBB); the text on it is black or white, whichever reads better.
            'announcement_color' => '#E0195F',
            // Under the price of flowers (not add-ons): the bouquet is made by hand and may differ from its photo.
            // Empty: no note.
            'photo_note' => [
                'az' => 'Hər buket əl ilə yığılır: çiçəklərin çaları və forması mövsümdən asılı olaraq şəkildəkindən bir qədər fərqlənə bilər, üslubu və dəyəri isə dəyişmir. Göndərməzdən əvvəl hazır buketin şəklini sifariş səhifəsində görəcəksiniz.',
                'ru' => 'Каждый букет собирается вручную: оттенок и форма цветов могут немного отличаться от фото в зависимости от сезона, стиль и стоимость сохраняются. Перед отправкой вы увидите фото готового букета на странице заказа.',
            ],
        ],
    ];

    /** @return array<string, array<string, mixed>> */
    public function all(): array
    {
        $all = Cache::rememberForever(self::cacheKey(), function () {
            $saved = Setting::query()->pluck('value', 'key');

            return collect(self::DEFAULTS)
                ->map(fn (array $defaults, string $group) => [...$defaults, ...array_intersect_key($saved[$group] ?? [], $defaults)])
                ->all();
        });

        return $this->withName($all);
    }

    /**
     * The shop's name in Azerbaijani (the one every language falls back to): what is saved in the panel, else APP_NAME.
     * For texts that are not per language: a payment's description, a message's sample.
     */
    public function shopName(): string
    {
        return (string) $this->group('shop')['name'][Locale::CONTENT_DEFAULT->value];
    }

    /**
     * Not saved yet: the name is APP_NAME, the title template "%s — " and the name. Outside the cache, so a changed
     * APP_NAME shows at once.
     *
     * @param  array<string, array<string, mixed>>  $all
     * @return array<string, array<string, mixed>>
     */
    private function withName(array $all): array
    {
        $default = Locale::CONTENT_DEFAULT->value;
        if (blank($all['shop']['name'][$default] ?? null)) {
            $all['shop']['name'] = [...($all['shop']['name'] ?? []), $default => (string) config('app.name')];
        }
        if (blank($all['seo']['title_template'][$default] ?? null)) {
            $all['seo']['title_template'] = [...($all['seo']['title_template'] ?? []), $default => '%s — '.$all['shop']['name'][$default]];
        }

        return $all;
    }

    /** @return array<string, mixed> */
    public function group(string $group): array
    {
        return $this->all()[$group];
    }

    /** @param array<string, mixed> $values */
    public function put(string $group, array $values): void
    {
        $current = Setting::query()->firstOrNew(['key' => $group]);
        $current->value = [...($current->value ?? []), ...array_intersect_key($values, self::DEFAULTS[$group])];
        // Saving the row clears the cache (Setting::booted).
        $current->save();
    }

    public function forget(): void
    {
        Cache::forget(self::cacheKey());
    }

    /** The "brand" row, created on first use, which holds the uploaded logo. */
    public function brandRecord(): Setting
    {
        return Setting::query()->firstOrCreate(['key' => 'brand'], ['value' => []]);
    }

    /**
     * The uploaded logo for the storefront's header and footer and the panel, with its size (the pages reserve
     * the space before it loads); null: the logo that ships with the code.
     *
     * @return array{url: string, width: int, height: int}|null
     */
    public function logo(): ?array
    {
        $media = Setting::query()->where('key', 'brand')->first()?->getFirstMedia('logo');

        return $media ? [
            'url' => $media->getUrl('site'),
            'width' => (int) $media->getCustomProperty('width'),
            'height' => (int) $media->getCustomProperty('height'),
        ] : null;
    }

    /**
     * The uploaded icon in the sizes a page links (tab 48, Android 192, iPhone 180); null: the neutral icons that
     * ship with the storefront and the panel (public/).
     *
     * @return array{small: string, icon: string, apple: string}|null
     */
    public function favicon(): ?array
    {
        $media = Setting::query()->where('key', 'brand')->first()?->getFirstMedia('favicon');

        return $media ? ['small' => $media->getUrl('small'), 'icon' => $media->getUrl('icon'), 'apple' => $media->getUrl('apple')] : null;
    }

    /** The "seo" row, created on first use, which holds the default share image. */
    public function seoRecord(): Setting
    {
        return Setting::query()->firstOrCreate(['key' => 'seo'], ['value' => []]);
    }
}
