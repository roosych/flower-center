<?php

namespace App\Models\Concerns;

use App\Support\CatalogCache;
use Spatie\Image\Enums\Fit;
use Spatie\MediaLibrary\MediaCollections\Models\Media;

/**
 * A storefront page that gathers products: a category, an occasion, a "for whom" collection.
 * They look alike: name, slug per language, short description, SEO text, line icon, the square
 * `image` for tiles (small, from 200×200) and the wide `banner` on top of the page, an order, on/off and "on the home page".
 * The model sets `storefrontSection()` ("catalog", "occasion", …): its pages live at /{locale}/{section}/{slug}.
 */
trait IsShowcase
{
    use HasStorefrontPage;

    public static function bootIsShowcase(): void
    {
        static::saved(fn () => CatalogCache::forget());
        static::deleted(fn () => CatalogCache::forget());
    }

    public function registerMediaCollections(): void
    {
        $this->addMediaCollection('image')
            ->singleFile()
            ->acceptsMimeTypes(['image/jpeg', 'image/png', 'image/webp'])
            ->registerMediaConversions(function (?Media $media = null) {
                $this->addMediaConversion('thumb')->fit(Fit::Crop, 160, 160)->format('webp')->nonQueued();
                $this->addMediaConversion('card')->fit(Fit::Max, 400, 400)->format('webp')->nonQueued();
            });

        $this->addMediaCollection('banner')
            ->singleFile()
            ->acceptsMimeTypes(['image/jpeg', 'image/png', 'image/webp'])
            ->registerMediaConversions(function (?Media $media = null) {
                $this->addMediaConversion('banner')->fit(Fit::Crop, 1920, 640)->format('webp')->nonQueued();
                $this->addMediaConversion('banner_sm')->fit(Fit::Crop, 960, 480)->format('webp')->nonQueued();
            });
    }
}
