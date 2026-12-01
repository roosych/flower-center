<?php

namespace App\Models;

use App\Support\SiteSettings;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Spatie\Image\Enums\Fit;
use Spatie\MediaLibrary\HasMedia;
use Spatie\MediaLibrary\InteractsWithMedia;
use Spatie\MediaLibrary\MediaCollections\Models\Media;

/**
 * One group of shop-wide settings ("shop", "seo") as JSON. Read through App\Support\SiteSettings, which
 * caches them and knows the defaults. The "seo" row also holds the default share image (og:image), the "brand" row
 * the logo.
 */
#[Fillable(['key', 'value'])]
class Setting extends Model implements HasMedia
{
    use InteractsWithMedia;

    /** Whatever writes a group (the settings page, a migration, tinker), the cached settings go with it. */
    protected static function booted(): void
    {
        static::saved(fn () => app(SiteSettings::class)->forget());
        static::deleted(fn () => app(SiteSettings::class)->forget());
    }

    protected function casts(): array
    {
        return ['value' => 'array'];
    }

    public function registerMediaCollections(): void
    {
        $this->addMediaCollection('og_image')
            ->singleFile()
            ->acceptsMimeTypes(['image/jpeg', 'image/png', 'image/webp'])
            ->registerMediaConversions(function (?Media $media = null) {
                // 1200×630 is what Facebook, Telegram and WhatsApp show without cropping.
                $this->addMediaConversion('og')->fit(Fit::Crop, 1200, 630)->format('jpg')->quality(85)->nonQueued();
            });

        // The logo keeps its transparency (WebP) and is shown at most ~80px high, so 400 is plenty for sharp screens.
        $this->addMediaCollection('logo')
            ->singleFile()
            ->acceptsMimeTypes(['image/png', 'image/webp', 'image/jpeg'])
            ->registerMediaConversions(function (?Media $media = null) {
                $this->addMediaConversion('site')->fit(Fit::Max, 1600, 400)->format('webp')->quality(90)->nonQueued();
            });

        // The icon of the browser's tab and of a phone's home screen (and the round mark beside the name where there
        // is no logo): square, cut from the middle of what was uploaded, PNG in the sizes browsers ask for.
        $this->addMediaCollection('favicon')
            ->singleFile()
            ->acceptsMimeTypes(['image/png', 'image/webp', 'image/jpeg'])
            ->registerMediaConversions(function (?Media $media = null) {
                $this->addMediaConversion('small')->fit(Fit::Crop, 48, 48)->format('png')->nonQueued();
                $this->addMediaConversion('icon')->fit(Fit::Crop, 192, 192)->format('png')->nonQueued();
                $this->addMediaConversion('apple')->fit(Fit::Crop, 180, 180)->format('png')->nonQueued();
            });
    }
}
