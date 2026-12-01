<?php

namespace App\Actions\Catalog;

use App\Enums\Locale;
use App\Support\Translations;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;

/**
 * Saves a storefront collection page (category, tag): its own fields, texts, slugs and SEO.
 * Slugs are made from the name once and then kept; an empty slug is made again from the name.
 * A language that gets its own name for the first time also gets its own slug (until then it borrowed
 * the Azerbaijani one), and the old address redirects.
 */
class SaveShowcase
{
    /** @param list<string> $own fields of this kind of page taken as they are (parent_id, type, …) */
    public function handle(Model $page, array $data, array $own = []): Model
    {
        return DB::transaction(function () use ($page, $data, $own) {
            $creating = ! $page->exists;
            $before = $creating ? [] : $page->getTranslations('name');

            $page->fill(collect($data)->only([...$own, 'icon', 'is_active', 'show_on_home'])->all());

            foreach (['name', 'description', 'seo_text'] as $field) {
                if (array_key_exists($field, $data)) {
                    $page->setTranslations($field, Translations::clean($data[$field]));
                }
            }

            $slugs = $creating ? [] : $page->getTranslations('slug');
            foreach (Locale::values() as $locale) {
                if (array_key_exists($locale, $data['slug'] ?? [])) {
                    $slugs[$locale] = (string) $data['slug'][$locale];
                } elseif (! $creating && empty($before[$locale]) && filled($page->getTranslation('name', $locale, false))) {
                    $slugs[$locale] = '';
                }
            }
            // Empty means "make it from the name" (spatie fills only empty ones, see IsShowcase::getSlugOptions()).
            $page->setTranslations('slug', $slugs);
            $page->save();

            if (array_key_exists('seo', $data)) {
                $page->saveSeo($data['seo']);
            }

            return $page->load(['seo', 'media']);
        });
    }
}
