<?php

namespace App\Http\Controllers\Api\V1\Store;

use App\Enums\Locale;
use App\Enums\ProductType;
use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Support\Colors;
use App\Support\ShareText;
use App\Support\Sitemap\SitemapBuilder;
use App\Support\SiteSettings;
use App\Support\Storefront;
use App\Support\Translations;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

/** What every storefront page needs: the shop's contacts, the search-engine defaults and the sitemap. */
class SiteController extends Controller
{
    /** `?locale=az|ru` (az by default); texts missing in Russian come in Azerbaijani. */
    public function show(Request $request, SiteSettings $settings): JsonResponse
    {
        $locale = Storefront::locale($request->query('locale'));
        $shop = $settings->group('shop');
        $seo = $settings->group('seo');
        $marketing = $settings->group('marketing');
        $pick = fn (?array $value) => Translations::pick($value, $locale->value);
        $image = $settings->seoRecord()->getFirstMedia('og_image');
        $instagram = $shop['instagram'] ? 'https://instagram.com/'.$shop['instagram'] : null;

        return response()->json(['data' => [
            'locale' => $locale->value,
            'locales' => Locale::values(),
            'shop' => [
                'name' => $pick($shop['name']),
                'phone' => $shop['phone'],
                'whatsapp' => $shop['whatsapp'],
                'email' => $shop['email'],
                'instagram' => $instagram,
                'address' => $pick($shop['address']),
                'working_hours' => $pick($shop['working_hours']),
            ],
            // The logo (null: the one that ships with the storefront) and the accent colour with the text that reads on it.
            'brand' => [
                'logo' => $settings->logo(),
                // The tab's and home screen's icon in its sizes; null: the storefront's own (public/).
                'favicon' => $settings->favicon(),
                'accent' => $settings->group('brand')['accent_color'],
                'accent_ink' => Colors::textOn($settings->group('brand')['accent_color']),
            ],
            // The bar on top of every page; null when switched off. `text_color` reads on `color` (black or white).
            'announcement' => $marketing['announcement_enabled'] && $pick($marketing['announcement_text'])
                ? [
                    'text' => $pick($marketing['announcement_text']),
                    'link' => $marketing['announcement_link'],
                    'color' => $marketing['announcement_color'],
                    'text_color' => Colors::textOn($marketing['announcement_color']),
                ]
                : null,
            // Under the price of flowers (not add-ons): made by hand, may differ from the photo; null: none.
            'photo_note' => $pick($marketing['photo_note']) ?: null,
            // The mixed bouquet's page for the catalog's "Build a bouquet"; null when there is none on the site.
            'mix' => ($mix = Product::query()->visible()->where('type', ProductType::Mix->value)->first())
                ? ['name' => $mix->getTranslation('name', $locale->value), 'path' => '/'.$locale->value.'/'.$mix->storefrontPath($locale)]
                : null,
            // The text pages for the footer ("Delivery and payment", "About us", the policies), in their order.
            'pages' => PageController::footer($locale),
            'seo' => [
                'title_template' => $pick($seo['title_template']),
                // Only in the page's own language (an Azerbaijani title on /ru is wrong in search and in a shared
                // link): not written in it — the shop's name, and a sentence about the shop.
                'home_title' => ($seo['home_title'][$locale->value] ?? null) ?: $pick($shop['name']),
                'home_description' => ($seo['home_description'][$locale->value] ?? null) ?: ShareText::home($locale, (string) $pick($shop['name'])),
                'og_image' => $image?->getUrl('og'),
                'alternates' => collect(Locale::cases())->mapWithKeys(fn (Locale $l) => [$l->value => Storefront::url($l)]),
            ],
            // Ready for <script type="application/ld+json"> on the home page.
            // Counters and verification codes the owner has set (ids only; the storefront builds the snippets).
            'tracking' => array_filter($settings->group('tracking')),
            'json_ld' => array_filter([
                '@context' => 'https://schema.org',
                '@type' => 'Florist',
                'name' => $pick($shop['name']),
                'url' => Storefront::url($locale),
                'telephone' => $shop['phone'],
                'email' => $shop['email'],
                'image' => $image?->getUrl('og'),
                'address' => $pick($shop['address']) ? ['@type' => 'PostalAddress', 'streetAddress' => $pick($shop['address']), 'addressCountry' => 'AZ'] : null,
                'sameAs' => $instagram ? [$instagram] : null,
            ]),
        ]]);
    }

    public function sitemap(SitemapBuilder $sitemap): Response
    {
        return response($sitemap->xml(), 200, ['Content-Type' => 'application/xml; charset=UTF-8']);
    }
}
