<?php

namespace App\Models\Concerns;

use App\Models\SlugRedirect;
use Illuminate\Database\Eloquent\Relations\MorphMany;

/**
 * Keeps every old slug of a page (per language) when it changes, so old links and search results
 * still lead to it with a 301. Used with spatie's HasTranslatableSlug, whose slug column is JSON per language.
 * The model names its slug column in `slugColumn()` (default "slug").
 */
trait HasSlugHistory
{
    public static function bootHasSlugHistory(): void
    {
        static::saved(function ($model) {
            $column = $model->slugColumn();
            // Still the values from before this save: Eloquent syncs the original only after "saved".
            // (Not wasRecentlyCreated: it stays true for the whole life of the instance.)
            $before = json_decode((string) $model->getRawOriginal($column), true) ?: [];
            $after = $model->getTranslations($column);
            if ($before === $after) {
                return;
            }

            foreach ($after as $locale => $slug) {
                // The current address is never a redirect, even if this page or another once used it.
                SlugRedirect::query()->where('model_type', $model->getMorphClass())
                    ->where('locale', $locale)->where('slug', $slug)->delete();
            }

            foreach ($before as $locale => $old) {
                if ($old && ($after[$locale] ?? null) !== $old) {
                    SlugRedirect::query()->updateOrCreate(
                        ['model_type' => $model->getMorphClass(), 'locale' => $locale, 'slug' => $old],
                        ['model_id' => $model->getKey()],
                    );
                }
            }
        });

        static::deleted(function ($model) {
            if (! method_exists($model, 'isForceDeleting') || $model->isForceDeleting()) {
                $model->slugRedirects()->delete();
            }
        });
    }

    public function slugColumn(): string
    {
        return 'slug';
    }

    public function slugRedirects(): MorphMany
    {
        return $this->morphMany(SlugRedirect::class, 'model');
    }
}
