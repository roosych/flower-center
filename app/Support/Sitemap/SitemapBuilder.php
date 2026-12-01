<?php

namespace App\Support\Sitemap;

use App\Enums\Locale;
use App\Models\Category;
use App\Models\Page;
use App\Models\Product;
use App\Models\Tag;
use App\Support\Storefront;
use Illuminate\Support\Facades\Cache;
use Spatie\Sitemap\Sitemap;
use Spatie\Sitemap\Tags\Url;

/**
 * The storefront's sitemap: every page once per language, each entry listing its other-language
 * versions (hreflang), so search engines show the Azerbaijani or Russian page to the right people.
 * Catalog modules add their pages through `pages()`; the result is cached until content changes.
 */
class SitemapBuilder
{
    private const CACHE_KEY = 'sitemap.xml';

    public function xml(): string
    {
        return Cache::remember(self::CACHE_KEY, now()->addHour(), fn () => $this->build()->render());
    }

    public static function forget(): void
    {
        Cache::forget(self::CACHE_KEY);
    }

    private function build(): Sitemap
    {
        $sitemap = Sitemap::create();

        foreach ($this->pages() as $page) {
            foreach (Locale::cases() as $locale) {
                $url = Url::create(Storefront::url($locale, $page['paths'][$locale->value]))
                    ->setPriority($page['priority'])
                    ->setChangeFrequency($page['frequency']);
                if (isset($page['updated_at'])) {
                    $url->setLastModificationDate($page['updated_at']);
                }
                foreach (Locale::cases() as $alternate) {
                    $url->addAlternate(Storefront::url($alternate, $page['paths'][$alternate->value]), $alternate->value);
                }
                $sitemap->add($url);
            }
        }

        return $sitemap;
    }

    /**
     * Each page with its path per language. Categories and products join here in their modules.
     *
     * @return iterable<array{paths: array<string, string>, priority: float, frequency: string, updated_at?: \DateTimeInterface}>
     */
    private function pages(): iterable
    {
        yield ['paths' => ['az' => '', 'ru' => ''], 'priority' => 1.0, 'frequency' => Url::CHANGE_FREQUENCY_DAILY];

        $indexable = fn ($q) => $q->visible()->whereDoesntHave('seo', fn ($seo) => $seo->where('noindex', true))->orderBy('id');
        $pages = [
            ...$indexable(Category::query())->get()->map(fn (Category $c) => [$c, $c->parent_id === null ? 0.9 : 0.8]),
            ...$indexable(Tag::query())->get()->map(fn (Tag $t) => [$t, 0.8]),
            ...$indexable(Page::query())->get()->map(fn (Page $p) => [$p, 0.4]),
            ...$indexable(Product::query()->where('type', '!=', 'addon'))->get()->map(fn (Product $p) => [$p, 0.7]),
        ];
        foreach ($pages as [$page, $priority]) {
            yield [
                'paths' => collect(Locale::cases())->mapWithKeys(fn (Locale $l) => [$l->value => $page->storefrontPath($l)])->all(),
                'priority' => $priority,
                'frequency' => Url::CHANGE_FREQUENCY_WEEKLY,
                'updated_at' => $page->updated_at,
            ];
        }
    }
}
