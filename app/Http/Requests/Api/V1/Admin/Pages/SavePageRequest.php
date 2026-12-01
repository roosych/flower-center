<?php

namespace App\Http\Requests\Api\V1\Admin\Pages;

use App\Enums\Locale;
use App\Enums\Permission;
use App\Models\Page;
use App\Support\Slugger;
use App\Support\Translations;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** A text page: title, address, the Markdown text, the delivery block, on/off, SEO. Partial on update. */
class SavePageRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can(Permission::PagesManage->value);
    }

    /** A typed slug is made a valid one by the same rules as a generated one. */
    protected function prepareForValidation(): void
    {
        if (is_array($slug = $this->input('slug'))) {
            $this->merge(['slug' => collect($slug)
                ->map(fn ($value, $locale) => is_string($value) ? Slugger::make($value, (string) $locale) : $value)
                ->all()]);
        }
    }

    public function rules(): array
    {
        /** @var Page|null $page */
        $page = $this->route('page');

        return [
            ...Translations::rules('name', required: true, max: 100, sometimes: $page !== null),
            'slug' => ['sometimes', 'nullable', 'array:'.implode(',', Locale::values())],
            ...collect(Locale::values())->mapWithKeys(fn (string $locale) => ["slug.{$locale}" => [
                'nullable', 'string', 'max:120', Rule::unique('pages', "slug->{$locale}")->ignore($page),
            ]])->all(),
            ...Translations::rules('body', max: 30000, sometimes: true),
            'show_delivery' => ['sometimes', 'boolean'],
            'is_active' => ['sometimes', 'boolean'],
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
            'name.az' => __('admin.pages.name'),
            'body.az' => __('admin.pages.body'),
            'body.ru' => __('admin.pages.body'),
            'slug.az' => __('admin.showcase.slug'),
            'slug.ru' => __('admin.showcase.slug'),
        ];
    }
}
