<?php

namespace App\Support;

use App\Enums\Locale;
use App\Support\Sitemap\SitemapBuilder;
use Closure;
use Illuminate\Support\Facades\Cache;

/** What the storefront reads of the catalog (menus, filters, sitemap), cached until the catalog changes. */
class CatalogCache
{
    private const PARTS = ['categories', 'tags', 'attributes'];

    public static function remember(string $part, Locale $locale, Closure $build): mixed
    {
        return Cache::rememberForever("store.{$part}.{$locale->value}", $build);
    }

    public static function forget(): void
    {
        foreach (self::PARTS as $part) {
            foreach (Locale::cases() as $locale) {
                Cache::forget("store.{$part}.{$locale->value}");
            }
        }
        SitemapBuilder::forget();
    }
}
