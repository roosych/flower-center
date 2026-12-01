<?php

namespace App\Http\Controllers\Api\V1\Store;

use App\Enums\Locale;
use App\Http\Controllers\Api\V1\Store\Concerns\RedirectsOldSlugs;
use App\Http\Controllers\Controller;
use App\Models\Page;
use App\Support\Storefront;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;

/** A text page of the site (/{locale}/info/{slug}); an old slug or the other language's answers 301 with `redirect`. */
class PageController extends Controller
{
    use RedirectsOldSlugs;

    public function show(Request $request, string $slug): JsonResponse
    {
        $locale = Storefront::locale($request->query('locale'));
        $page = Page::query()->where("slug->{$locale->value}", $slug)->with('seo')->first();
        if ($page === null) {
            return $this->redirectFor(Page::class, $slug, $locale);
        }
        abort_unless($page->isVisible(), 404);

        $name = $page->getTranslation('name', $locale->value);
        $body = $page->getTranslation('body', $locale->value) ?: null;
        $plain = Page::plain($body);
        $crumbs = [
            ['name' => $locale === Locale::Ru ? 'Главная' : 'Ana səhifə', 'url' => Storefront::url($locale)],
            ['name' => $name, 'url' => $page->storefrontUrl($locale)],
        ];

        return response()->json(['data' => [
            'id' => $page->id,
            'name' => $name,
            'slug' => $page->getTranslation('slug', $locale->value),
            'path' => '/'.$locale->value.'/'.$page->storefrontPath($locale),
            'body' => $body,
            'show_delivery' => $page->show_delivery,
            'updated_at' => $page->updated_at,
            'breadcrumbs' => $crumbs,
            'json_ld' => [
                '@context' => 'https://schema.org',
                '@type' => 'BreadcrumbList',
                'itemListElement' => array_map(fn (array $crumb, int $i) => [
                    '@type' => 'ListItem', 'position' => $i + 1, 'name' => $crumb['name'], 'item' => $crumb['url'],
                ], $crumbs, array_keys($crumbs)),
            ],
            'seo' => [
                'title' => $page->seoTitle($locale->value, $name),
                'description' => $page->seoDescription($locale->value, $plain !== '' ? mb_strimwidth($plain, 0, 160, '…') : null),
                'noindex' => (bool) $page->seo?->noindex,
                'canonical_url' => $page->seo?->canonical_url ?: $page->storefrontUrl($locale),
                'og_image' => null,
                'alternates' => collect(Locale::cases())->mapWithKeys(fn (Locale $l) => [$l->value => $page->storefrontUrl($l)]),
            ],
        ]]);
    }

    /** The footer's links: the switched-on pages in their order. Cached until a page changes. */
    public static function footer(Locale $locale): array
    {
        $all = Cache::rememberForever(Page::FOOTER_CACHE, fn () => Page::query()->visible()->orderBy('position')->orderBy('id')->get()
            ->map(fn (Page $page) => collect(Locale::cases())->mapWithKeys(fn (Locale $l) => [$l->value => [
                'name' => $page->getTranslation('name', $l->value),
                'path' => '/'.$l->value.'/'.$page->storefrontPath($l),
            ]])->all())
            ->all());

        return array_map(fn (array $page) => $page[$locale->value], $all);
    }
}
