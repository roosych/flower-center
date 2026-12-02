<?php

namespace App\Http\Requests\Api\V1\Admin\Catalog;

use App\Enums\AttributeType;
use App\Enums\Locale;
use App\Enums\Permission;
use App\Enums\ProductAudience;
use App\Enums\ProductType;
use App\Models\Attribute;
use App\Models\FlowerColor;
use App\Models\Product;
use App\Support\Slugger;
use App\Support\Translations;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * A product with everything it has; on update only the parts sent change, and a list that is sent
 * (categories, tags, attributes, stem options, colours, packagings) replaces the one stored.
 * Money in qəpik (49.90 ₼ → 4990).
 */
class SaveProductRequest extends FormRequest
{
    public function authorize(): bool
    {
        $permission = $this->product() === null ? Permission::ProductsCreate : Permission::ProductsUpdate;

        return $this->user()->can($permission->value);
    }

    protected function prepareForValidation(): void
    {
        if (is_array($slug = $this->input('slug'))) {
            $this->merge(['slug' => collect($slug)->map(fn ($v, $l) => is_string($v) ? Slugger::make($v, (string) $l) : $v)->all()]);
        }
    }

    public function rules(): array
    {
        $product = $this->product();
        $type = $product?->type ?? ProductType::tryFrom((string) $this->input('type'));
        $partial = $product !== null;
        $constructor = $type === ProductType::Constructor;
        $mix = $type === ProductType::Mix;
        $on = fn (string $rule) => $partial ? 'sometimes' : $rule;

        return [
            'type' => [$partial ? 'prohibited' : 'required', Rule::enum(ProductType::class)],
            'category_id' => [$type === ProductType::Addon ? 'nullable' : $on('required'), 'integer', Rule::exists('categories', 'id')],
            'categories' => ['sometimes', 'array'],
            'categories.*' => ['integer', 'distinct', Rule::exists('categories', 'id')],
            'tags' => ['sometimes', 'array'],
            'tags.*' => ['integer', 'distinct', Rule::exists('tags', 'id')],
            ...Translations::rules('name', required: true, max: 150, sometimes: $partial),
            'slug' => ['sometimes', 'nullable', 'array:'.implode(',', Locale::values())],
            ...collect(Locale::values())->mapWithKeys(fn (string $l) => ["slug.{$l}" => ['nullable', 'string', 'max:120', Rule::unique('products', "slug->{$l}")->ignore($product)]])->all(),
            ...Translations::rules('description', max: 5000, sometimes: true),
            ...Translations::rules('seo_text', max: 10000, sometimes: true),
            'seo' => ['sometimes', 'array:title,description,noindex,canonical_url'],
            ...Translations::rules('seo.title', max: 120, sometimes: true),
            ...Translations::rules('seo.description', max: 300, sometimes: true),
            'seo.noindex' => ['sometimes', 'boolean'],
            'seo.canonical_url' => ['sometimes', 'nullable', 'url:https,http', 'max:255'],
            // Empty on creation: the next article of the type (BQ-0013); once given, it can be changed but not cleared.
            'sku' => ['sometimes', $partial ? 'required' : 'nullable', 'string', 'max:40', 'regex:/^[\pL\pN._\/-]+$/u', Rule::unique('products', 'sku')->ignore($product)],
            'price' => [$constructor || $mix ? 'prohibited' : $on('required'), 'integer', 'min:0', 'max:100000000'],
            // The mixed bouquet takes its flowers' sales; it has none of its own.
            'sale_percent' => [$mix ? 'prohibited' : 'sometimes', 'nullable', 'integer', 'between:1,90'],
            'sale_starts_on' => ['sometimes', 'nullable', 'date_format:Y-m-d'],
            'sale_ends_on' => ['sometimes', 'nullable', 'date_format:Y-m-d', 'after_or_equal:sale_starts_on'],
            'is_active' => ['sometimes', 'boolean'],
            // The mixed bouquet is for the site only.
            'audience' => ['sometimes', $mix ? Rule::in([ProductAudience::Retail->value]) : Rule::enum(ProductAudience::class)],
            'partner_min_qty' => [$mix ? 'prohibited' : 'sometimes', 'nullable', 'integer', 'between:1,9999'],
            'partner_qty_step' => [$mix ? 'prohibited' : 'sometimes', 'nullable', 'integer', 'between:1,9999'],
            'is_new' => ['sometimes', 'boolean'],
            'is_bestseller' => ['sometimes', 'boolean'],

            'attributes' => ['sometimes', 'array'],
            'attributes.*.attribute_id' => ['required', 'integer', 'distinct', Rule::exists('attributes', 'id')],
            'attributes.*.value_ids' => ['sometimes', 'array'],
            'attributes.*.value_ids.*' => ['integer', 'distinct'],
            'attributes.*.number' => ['sometimes', 'nullable', 'numeric', 'min:0', 'max:99999999'],

            // What one piece takes from the stock (a constructor: its extras beside the stems).
            'components' => ['sometimes', 'array', 'max:50'],
            'components.*.stock_item_id' => ['required', 'integer', 'distinct', Rule::exists('stock_items', 'id')],
            'components.*.quantity' => ['required', 'integer', 'between:1,10000'],

            // Constructor only.
            ...($constructor ? [
                'stems_min' => [$on('required'), 'integer', 'between:1,1001'],
                'stems_max' => [$on('required'), 'integer', 'between:1,1001', 'gte:stems_min'],
                'stems_step' => ['sometimes', 'integer', 'between:1,100'],
                'stems_default' => [$on('required'), 'integer', 'between:1,1001'],
                'stems_presets' => ['sometimes', 'array', 'max:8'],
                'stems_presets.*' => ['integer', 'distinct', 'between:1,1001'],
                'stem_options' => [$on('required'), 'array', 'min:1', 'max:10'],
                'stem_options.*.id' => ['sometimes', 'nullable', 'integer'],
                'stem_options.*.height' => ['required', 'integer', 'min:1', 'max:999', 'distinct'],
                'stem_options.*.stem_price' => ['required', 'integer', 'min:0', 'max:10000000'],
                'stem_options.*.stock_item_id' => ['sometimes', 'nullable', 'integer', Rule::exists('stock_items', 'id')],
                'stem_options.*.is_default' => ['sometimes', 'boolean'],
                'stem_options.*.is_active' => ['sometimes', 'boolean'],
                'packagings' => ['sometimes', 'array', 'max:20'],
                'packagings.*.id' => ['required', 'integer', 'distinct', Rule::exists('packagings', 'id')],
                'packagings.*.is_default' => ['sometimes', 'boolean'],
            ] : ($mix ? [
                // The stems of the whole bouquet; the flowers come from the categories given (and their subcategories).
                'stems_min' => [$on('required'), 'integer', 'between:1,1001'],
                'stems_max' => [$on('required'), 'integer', 'between:1,1001', 'gte:stems_min'],
                'mix_kinds_max' => ['sometimes', 'nullable', 'integer', 'between:1,20'],
                'mix_categories' => [$on('required'), 'array', 'min:1', 'max:20'],
                'mix_categories.*' => ['integer', 'distinct', Rule::exists('categories', 'id')],
                'packagings' => ['sometimes', 'array', 'max:20'],
                'packagings.*.id' => ['required', 'integer', 'distinct', Rule::exists('packagings', 'id')],
                'packagings.*.is_default' => ['sometimes', 'boolean'],
                'stems_default' => ['prohibited'], 'stems_presets' => ['prohibited'], 'stem_options' => ['prohibited'],
            ] : [
                'stems_min' => ['prohibited'], 'stems_max' => ['prohibited'], 'stems_default' => ['prohibited'],
                'stem_options' => ['prohibited'], 'packagings' => ['prohibited'],
            ])),
            ...($mix ? [] : ['mix_kinds_max' => ['prohibited'], 'mix_categories' => ['prohibited']]),
            // The colours from the palette, for the colour filter and the product page: a flower by the stem is one
            // flower in one colour (its other colours are products of their own), a bouquet any; an add-on none.
            // The mixed bouquet is in the colours its customer picks.
            ...($type === ProductType::Addon || $mix ? ['colors' => ['prohibited']] : [
                'colors' => ['sometimes', 'array', $constructor ? 'max:1' : 'max:20'],
                'colors.*' => ['array:flower_color_id'],
                'colors.*.flower_color_id' => ['required', 'integer', 'distinct', Rule::exists('flower_colors', 'id')],
            ]),
        ];
    }

    /** What the rules cannot say alone: values of the right attribute, a default within range, one default each. */
    public function after(): array
    {
        return [function (Validator $validator) {
            if ($validator->errors()->isNotEmpty()) {
                return;
            }
            $product = $this->product();

            // One mixed bouquet for the whole shop.
            if ($product === null && $this->input('type') === ProductType::Mix->value && Product::query()->where('type', ProductType::Mix->value)->exists()) {
                $validator->errors()->add('type', __('admin.products.mix_exists'));
            }

            $attributes = Attribute::query()->with('values:id,attribute_id')->findMany(collect($this->input('attributes', []))->pluck('attribute_id'))->keyBy('id');
            foreach ($this->input('attributes', []) as $i => $row) {
                $attribute = $attributes[$row['attribute_id']];
                $ids = $row['value_ids'] ?? [];
                if ($attribute->type === AttributeType::Number) {
                    if (! isset($row['number'])) {
                        $validator->errors()->add("attributes.{$i}.number", __('admin.products.attribute_needs_number'));
                    }
                } elseif (array_diff($ids, $attribute->values->pluck('id')->all()) !== []) {
                    $validator->errors()->add("attributes.{$i}.value_ids", __('admin.products.attribute_value_mismatch'));
                } elseif ($attribute->type === AttributeType::Select && count($ids) > 1) {
                    $validator->errors()->add("attributes.{$i}.value_ids", __('admin.products.attribute_single_value'));
                }
            }

            // A range holds also when only one end is sent: the other is the saved one.
            $min = $this->input('stems_min', $product?->stems_min);
            $max = $this->input('stems_max', $product?->stems_max);
            if ($min !== null && $max !== null && $max < $min) {
                $validator->errors()->add('stems_max', __('validation.gte.numeric', ['attribute' => $validator->getDisplayableAttribute('stems_max'), 'value' => $min]));
            }
            $saleFrom = $this->input('sale_starts_on', $product?->sale_starts_on?->toDateString());
            $saleTo = $this->input('sale_ends_on', $product?->sale_ends_on?->toDateString());
            if ($saleFrom !== null && $saleTo !== null && $saleTo < $saleFrom) {
                $validator->errors()->add('sale_ends_on', __('validation.after_or_equal', ['attribute' => $validator->getDisplayableAttribute('sale_ends_on'), 'date' => $saleFrom]));
            }
            if ($min !== null && $max !== null) {
                $default = $this->input('stems_default', $product?->stems_default);
                if ($default !== null && ($default < $min || $default > $max)) {
                    $validator->errors()->add('stems_default', __('admin.products.stems_out_of_range', ['min' => $min, 'max' => $max]));
                }
                foreach ($this->input('stems_presets', []) as $preset) {
                    if ($preset < $min || $preset > $max) {
                        $validator->errors()->add('stems_presets', __('admin.products.presets_range', ['min' => $min, 'max' => $max]));
                        break;
                    }
                }
            }

            foreach (['stem_options', 'packagings'] as $list) {
                if (collect($this->input($list, []))->where('is_default', true)->count() > 1) {
                    $validator->errors()->add($list, __('admin.products.one_default'));
                }
            }
            // What the site shows first must be on sale; and something must be.
            foreach ($this->input('stem_options', []) as $i => $row) {
                if (($row['is_default'] ?? false) && ! ($row['is_active'] ?? true)) {
                    $validator->errors()->add("stem_options.{$i}.is_active", __('admin.products.default_inactive'));
                }
            }
            if ($this->has('stem_options') && ! collect($this->input('stem_options'))->contains(fn ($row) => $row['is_active'] ?? true)) {
                $validator->errors()->add('stem_options', __('admin.products.no_active_height'));
            }

            // A hidden shop colour stays where it was chosen, but is not chosen anew.
            if ($this->has('colors')) {
                $had = $product?->colors()->pluck('flower_color_id')->all() ?? [];
                $hidden = FlowerColor::query()->where('is_active', false)->pluck('id')->all();
                foreach ($this->input('colors', []) as $i => $color) {
                    $id = $color['flower_color_id'] ?? null;
                    if (in_array($id, $hidden, true) && ! in_array($id, $had, true)) {
                        $validator->errors()->add("colors.{$i}.flower_color_id", __('admin.products.color_hidden'));
                    }
                }
            }
        }];
    }

    public function messages(): array
    {
        return [
            'stem_options.*.height.distinct' => __('admin.products.height_twice'),
            'colors.*.flower_color_id.distinct' => __('admin.products.color_twice'),
        ];
    }

    public function attributes(): array
    {
        return [
            'name.az' => __('admin.products.fields.name'),
            'price' => __('admin.products.fields.price'),
            'category_id' => __('admin.products.fields.category_id'),
            'stem_options' => __('admin.products.fields.stem_options'),
            'sale_percent' => __('admin.products.fields.sale_percent'),
        ];
    }

    private function product(): ?Product
    {
        return $this->route('product');
    }
}
