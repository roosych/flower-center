<?php

namespace App\Http\Requests\Concerns;

use App\Enums\CategoryIcon;
use App\Enums\Locale;
use App\Support\Slugger;
use App\Support\Translations;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Validation\Rule;

/** The fields every storefront collection page has (see App\Models\Concerns\IsShowcase). */
trait ShowcaseRules
{
    /** A typed slug is made a valid one by the same rules as a generated one ("Qırmızı Güllər" → qirmizi-guller). */
    protected function prepareForValidation(): void
    {
        if (is_array($slug = $this->input('slug'))) {
            $this->merge(['slug' => collect($slug)
                ->map(fn ($value, $locale) => is_string($value) ? Slugger::make($value, (string) $locale) : $value)
                ->all()]);
        }
    }

    /** @return array<string, list<mixed>> */
    protected function showcaseRules(string $table, ?Model $page): array
    {
        return [
            ...Translations::rules('name', required: true, max: 100, sometimes: $page !== null),
            'slug' => ['sometimes', 'nullable', 'array:'.implode(',', Locale::values())],
            ...collect(Locale::values())->mapWithKeys(fn (string $locale) => ["slug.{$locale}" => [
                'nullable', 'string', 'max:120', Rule::unique($table, "slug->{$locale}")->ignore($page),
            ]])->all(),
            ...Translations::rules('description', max: 500, sometimes: true),
            ...Translations::rules('seo_text', max: 10000, sometimes: true),
            'icon' => ['sometimes', 'nullable', Rule::enum(CategoryIcon::class)],
            'is_active' => ['sometimes', 'boolean'],
            'show_on_home' => ['sometimes', 'boolean'],
            'seo' => ['sometimes', 'array:title,description,noindex,canonical_url'],
            ...Translations::rules('seo.title', max: 120, sometimes: true),
            ...Translations::rules('seo.description', max: 300, sometimes: true),
            'seo.noindex' => ['sometimes', 'boolean'],
            'seo.canonical_url' => ['sometimes', 'nullable', 'url:https,http', 'max:255'],
        ];
    }

    public function attributes(): array
    {
        return [
            'name.az' => __('admin.showcase.name'),
            'slug.az' => __('admin.showcase.slug'),
            'slug.ru' => __('admin.showcase.slug'),
        ];
    }
}
