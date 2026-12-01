<?php

namespace App\Actions\Pages;

use App\Enums\Locale;
use App\Models\Page;
use App\Support\Translations;
use Illuminate\Support\Facades\DB;

/**
 * Saves a text page. The address is made from the title once and then kept (renaming does not move a page search
 * engines know); an empty slug is made again from the title, and an old address redirects (HasSlugHistory).
 */
class SavePage
{
    public function handle(Page $page, array $data): Page
    {
        return DB::transaction(function () use ($page, $data) {
            $creating = ! $page->exists;
            $before = $creating ? [] : $page->getTranslations('name');

            $page->fill(collect($data)->only(['show_delivery', 'is_active'])->all());
            foreach (['name', 'body'] as $field) {
                if (array_key_exists($field, $data)) {
                    $page->setTranslations($field, Translations::clean($data[$field]));
                }
            }

            $slugs = $creating ? [] : $page->getTranslations('slug');
            foreach (Locale::values() as $locale) {
                if (array_key_exists($locale, $data['slug'] ?? [])) {
                    $slugs[$locale] = (string) $data['slug'][$locale];
                } elseif (! $creating && empty($before[$locale]) && filled($page->getTranslation('name', $locale, false))) {
                    // A language that gets its own title for the first time gets its own address.
                    $slugs[$locale] = '';
                }
            }
            $page->setTranslations('slug', $slugs);
            $page->save();

            if (array_key_exists('seo', $data)) {
                $page->saveSeo($data['seo']);
            }

            return $page->load('seo');
        });
    }
}
