<?php

namespace App\Http\Controllers\Concerns;

use App\Support\CatalogCache;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;

/**
 * The two pictures of a storefront collection page: `image` (square, home page and menu tiles) and
 * `banner` (wide, top of the page). JPEG, PNG or WebP up to 8 MB, no smaller than they are shown.
 */
trait ManagesShowcaseMedia
{
    private const SHOWCASE_MEDIA = [
        'image' => 'dimensions:min_width=200,min_height=200',
        'banner' => 'dimensions:min_width=1600,min_height=500',
    ];

    protected function storeShowcaseMedia(Request $request, Model $page, string $collection): void
    {
        $request->validate(['image' => ['required', 'image', 'mimes:jpeg,png,webp', 'max:8192', self::SHOWCASE_MEDIA[$collection]]]);

        $page->addMediaFromRequest('image')
            ->withCustomProperties(['alt' => $page->getTranslations('name')])
            ->toMediaCollection($collection);
        activity()->performedOn($page)->event('updated')->log($collection);
        CatalogCache::forget();
    }

    protected function removeShowcaseMedia(Model $page, string $collection): void
    {
        $page->clearMediaCollection($collection);
        CatalogCache::forget();
    }
}
