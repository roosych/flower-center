<?php

namespace App\Http\Resources\V1\Concerns;

use App\Enums\Locale;
use App\Http\Resources\V1\MediaResource;

/** What the admin panel edits of every storefront collection page, every language at once. */
trait ShowcaseFields
{
    protected function showcaseFields(): array
    {
        $translations = fn (string $field) => $this->getTranslations($field) ?: null;
        $image = $this->getFirstMedia('image');
        $banner = $this->getFirstMedia('banner');

        return [
            'id' => $this->id,
            'name' => $this->getTranslations('name'),
            'slug' => $this->getTranslations('slug'),
            'description' => $translations('description'),
            'seo_text' => $translations('seo_text'),
            'icon' => $this->icon,
            'position' => $this->position,
            'is_active' => $this->is_active,
            'show_on_home' => $this->show_on_home,
            'image' => $image ? new MediaResource($image) : null,
            'banner' => $banner ? new MediaResource($banner) : null,
            'seo' => [
                'title' => $this->seo?->title,
                'description' => $this->seo?->description,
                'noindex' => (bool) $this->seo?->noindex,
                'canonical_url' => $this->seo?->canonical_url,
            ],
            'urls' => collect(Locale::cases())->mapWithKeys(fn (Locale $locale) => [$locale->value => $this->storefrontUrl($locale)]),
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
        ];
    }
}
