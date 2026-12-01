<?php

namespace App\Models\Concerns;

use App\Enums\Locale;
use App\Support\Slugger;
use App\Support\Storefront;
use Spatie\Sluggable\SlugOptions;

/**
 * A model with its own storefront page at /{locale}/{section}/{slug}: the slug per language is made from the
 * name once and then kept (renaming must not move a page search engines know). Used with spatie's
 * HasTranslatableSlug and HasSlugHistory. The model names its section in `storefrontSection()`.
 */
trait HasStorefrontPage
{
    abstract public function storefrontSection(): string;

    public function getSlugOptions(): SlugOptions
    {
        return SlugOptions::createWithLocales(Locale::values())
            // Each language by its own rules; a language without its name gets a slug from the Azerbaijani one.
            ->generateSlugsFrom(fn ($page, string $locale) => Slugger::source($page->getTranslation('name', $locale), $locale))
            ->saveSlugsTo('slug')
            ->preventOverwrite()
            ->slugsShouldBeNoLongerThan(120);
    }

    public function storefrontPath(Locale $locale): string
    {
        return $this->storefrontSection().'/'.$this->getTranslation('slug', $locale->value);
    }

    public function storefrontUrl(Locale $locale): string
    {
        return Storefront::url($locale, $this->storefrontPath($locale));
    }
}
