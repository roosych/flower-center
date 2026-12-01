<?php

namespace App\Http\Controllers\Api\V1\Store;

use App\Enums\AttributeType;
use App\Enums\Locale;
use App\Enums\TagType;
use App\Http\Controllers\Api\V1\Store\Concerns\RedirectsOldSlugs;
use App\Http\Controllers\Controller;
use App\Models\Attribute;
use App\Models\AttributeValue;
use App\Models\Category;
use App\Models\Tag;
use App\Support\CatalogCache;
use App\Support\ShareImage;
use App\Support\ShareText;
use App\Support\SiteSettings;
use App\Support\Storefront;
use App\Support\Translations;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Spatie\MediaLibrary\MediaCollections\Models\Media;

/**
 * The catalog as the storefront shows it: only what is switched on, texts in the asked language (`?locale=az|ru`,
 * Azerbaijani by default; a text missing in Russian comes in Azerbaijani).
 *
 * A page asked by an old slug, or by the other language's slug, answers 301 with `redirect` (where to send
 * the visitor) instead of the page, so links and search results never break.
 */
class CatalogController extends Controller
{
    use RedirectsOldSlugs;

    /** The menu tree: top categories with their subcategories. `?home=1`: only the top ones marked for the home page. */
    public function categories(Request $request): JsonResponse
    {
        $locale = Storefront::locale($request->query('locale'));
        $tree = CatalogCache::remember('categories', $locale, fn () => Category::query()
            ->visible()
            ->whereNull('parent_id')
            ->with(['media', 'children' => fn ($q) => $q->where('is_active', true)->with('media')])
            ->orderBy('position')->orderBy('id')
            ->get()
            ->map(fn (Category $category) => [
                ...$this->card($category, $locale),
                'show_on_home' => $category->show_on_home,
                'children' => $category->children->map(fn (Category $child) => $this->card($child, $locale))->values()->all(),
            ])
            ->all());

        return response()->json(['data' => $this->onlyHome($request, $tree)]);
    }

    public function category(Request $request, string $slug): JsonResponse
    {
        $locale = Storefront::locale($request->query('locale'));
        $category = Category::query()->where("slug->{$locale->value}", $slug)->with(['parent', 'seo', 'media'])->first();
        if ($category === null) {
            return $this->redirectFor(Category::class, $slug, $locale);
        }
        abort_unless($category->isVisible(), 404);

        $children = $category->children()->where('is_active', true)->with('media')->get();

        return response()->json(['data' => [
            ...$this->page($category, $locale, $category->parent),
            'parent' => $category->parent ? $this->card($category->parent, $locale) : null,
            'children' => $children->map(fn (Category $child) => $this->card($child, $locale))->values(),
        ]]);
    }

    /**
     * Occasions and recipient collections for the menu, grouped by kind (`occasion`, `recipient`).
     * `?type=` one kind only, `?home=1` only the ones marked for the home page.
     */
    public function tags(Request $request): JsonResponse
    {
        $request->validate(['type' => ['sometimes', Rule::enum(TagType::class)]]);
        $locale = Storefront::locale($request->query('locale'));
        $all = CatalogCache::remember('tags', $locale, fn () => Tag::query()->visible()->with('media')
            ->orderBy('position')->orderBy('id')->get()
            ->groupBy(fn (Tag $tag) => $tag->type->value)
            ->map(fn ($tags) => $tags->map(fn (Tag $tag) => [...$this->card($tag, $locale), 'show_on_home' => $tag->show_on_home])->values()->all())
            ->all());

        $groups = collect(TagType::values())->mapWithKeys(fn (string $type) => [$type => $this->onlyHome($request, $all[$type] ?? [])]);

        return response()->json(['data' => $request->query('type') ? $groups[$request->query('type')] : $groups]);
    }

    /** An occasion or recipient page; `type` tells which section of the storefront it belongs to. */
    public function tag(Request $request, string $slug): JsonResponse
    {
        $locale = Storefront::locale($request->query('locale'));
        $tag = Tag::query()->where("slug->{$locale->value}", $slug)->with(['seo', 'media'])->first();
        if ($tag === null) {
            return $this->redirectFor(Tag::class, $slug, $locale);
        }
        abort_unless($tag->isVisible(), 404);

        return response()->json(['data' => [...$this->page($tag, $locale), 'type' => $tag->type]]);
    }

    /**
     * The storefront filters: filterable attributes in their order. A list kind comes with its values
     * (`code` goes into the address: `?uslub=klassik,rustik`), a number with its unit (filtered by a range).
     */
    public function attributes(Request $request): JsonResponse
    {
        $locale = Storefront::locale($request->query('locale'));

        return response()->json(['data' => CatalogCache::remember('attributes', $locale, fn () => Attribute::query()
            ->where('is_filterable', true)->with('values')->orderBy('position')->orderBy('id')->get()
            ->map(fn (Attribute $attribute) => [
                'code' => $attribute->code,
                'name' => $attribute->getTranslation('name', $locale->value),
                'type' => $attribute->type,
                'unit' => $attribute->type === AttributeType::Number ? ($attribute->getTranslation('unit', $locale->value) ?: null) : null,
                'values' => $attribute->type->hasValues()
                    ? $attribute->values->map(fn (AttributeValue $value) => [
                        'code' => $value->code,
                        'name' => $value->getTranslation('name', $locale->value),
                    ])->values()->all()
                    : null,
            ])->all())]);
    }

    /** Everything a collection page shows besides its products: texts, pictures, SEO, breadcrumbs. */
    private function page(Category|Tag $page, Locale $locale, ?Category $parent = null): array
    {
        $name = $page->getTranslation('name', $locale->value);
        $description = $page->getTranslation('description', $locale->value) ?: null;
        $banner = $page->getFirstMedia('banner');
        $image = $page->getFirstMedia('image');

        $crumbs = collect([
            ['name' => $locale === Locale::Ru ? 'Главная' : 'Ana səhifə', 'url' => Storefront::url($locale)],
            ...($parent ? [['name' => $parent->getTranslation('name', $locale->value), 'url' => $parent->storefrontUrl($locale)]] : []),
            ['name' => $name, 'url' => $page->storefrontUrl($locale)],
        ])->values();

        return [
            ...$this->card($page, $locale),
            'description' => $description,
            'seo_text' => $page->getTranslation('seo_text', $locale->value) ?: null,
            'banner' => $banner ? $this->sizes($banner, ['banner', 'banner_sm']) : null,
            'seo' => [
                'title' => $page->seoTitle($locale->value, $name),
                'description' => $page->seoDescription($locale->value, $description
                    ? mb_strimwidth(preg_replace('/\s+/u', ' ', trim($description)), 0, 160, '…')
                    : ShareText::page($locale, $name, (string) Translations::pick(app(SiteSettings::class)->group('shop')['name'], $locale->value))),
                'noindex' => (bool) $page->seo?->noindex,
                'canonical_url' => $page->seo?->canonical_url ?: $page->storefrontUrl($locale),
                // 1200×630 JPEG from the banner, else the tile's picture.
                'og_image' => $banner ? ShareImage::url($banner, 'banner') : ShareImage::url($image),
                'og_image_alt' => $name,
                'alternates' => collect(Locale::cases())->mapWithKeys(fn (Locale $l) => [$l->value => $page->storefrontUrl($l)]),
            ],
            'breadcrumbs' => $crumbs,
            'json_ld' => [
                '@context' => 'https://schema.org',
                '@type' => 'BreadcrumbList',
                'itemListElement' => $crumbs->map(fn (array $crumb, int $i) => [
                    '@type' => 'ListItem', 'position' => $i + 1, 'name' => $crumb['name'], 'item' => $crumb['url'],
                ]),
            ],
        ];
    }

    /** What a tile or a menu item needs. */
    private function card(Category|Tag $page, Locale $locale): array
    {
        $image = $page->getFirstMedia('image');
        $name = $page->getTranslation('name', $locale->value);

        return [
            'id' => $page->id,
            'name' => $name,
            'slug' => $page->getTranslation('slug', $locale->value),
            'path' => '/'.$locale->value.'/'.$page->storefrontPath($locale),
            'icon' => $page->icon,
            'image' => $image ? [...$this->sizes($image, ['thumb', 'card']), 'alt' => Translations::pick($image->getCustomProperty('alt'), $locale->value) ?? $name] : null,
        ];
    }

    /** @param list<array<string, mixed>> $items */
    private function onlyHome(Request $request, array $items): array
    {
        if (! $request->boolean('home')) {
            return $items;
        }

        return array_values(array_map(
            fn (array $item) => array_diff_key($item, ['children' => true]),
            array_filter($items, fn (array $item) => $item['show_on_home']),
        ));
    }

    /** @param list<string> $conversions */
    private function sizes(Media $media, array $conversions): array
    {
        return collect($conversions)->mapWithKeys(fn (string $c) => [$c => $media->hasGeneratedConversion($c) ? $media->getUrl($c) : $media->getUrl()])->all();
    }
}
