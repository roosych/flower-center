<?php

namespace App\Models\Concerns;

use App\Models\SeoMeta;
use App\Support\Translations;
use Illuminate\Database\Eloquent\Relations\MorphOne;

/**
 * A page with its own search-engine title and description. Without them the storefront uses the page's
 * name and text; `seoTitle()`/`seoDescription()` give what to show, already with that fallback.
 */
trait HasSeo
{
    public static function bootHasSeo(): void
    {
        static::deleting(function ($model) {
            if (! method_exists($model, 'isForceDeleting') || $model->isForceDeleting()) {
                $model->seo()->delete();
            }
        });
    }

    public function seo(): MorphOne
    {
        return $this->morphOne(SeoMeta::class, 'model');
    }

    /** @param array{title?: ?array, description?: ?array, noindex?: bool, canonical_url?: ?string} $data */
    public function saveSeo(array $data): void
    {
        $values = collect($data)->only(['title', 'description', 'noindex', 'canonical_url']);
        foreach (['title', 'description'] as $field) {
            if ($values->has($field)) {
                $values[$field] = Translations::clean($values[$field]) ?: null;
            }
        }

        $this->seo()->updateOrCreate([], $values->all());
        $this->unsetRelation('seo');
    }

    public function seoTitle(string $locale, ?string $fallback): ?string
    {
        return Translations::pick($this->seo?->title, $locale) ?? $fallback;
    }

    public function seoDescription(string $locale, ?string $fallback): ?string
    {
        return Translations::pick($this->seo?->description, $locale) ?? $fallback;
    }
}
