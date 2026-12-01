<?php

namespace App\Actions\Catalog;

use App\Enums\Locale;
use App\Models\Product;
use App\Models\ProductColor;
use App\Models\ProductStemOption;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * A new product made from another to change a little: everything it has (photos too) but the address, article
 * and SEO, which a page must have its own; named "… (копия)" and hidden until it is looked over.
 */
class CopyProduct
{
    private const SUFFIX = ['az' => ' (kopya)', 'ru' => ' (копия)'];

    public function __construct(private SaveProductAction $save) {}

    public function handle(Product $source): Product
    {
        // The mixed bouquet is one for the whole shop.
        if ($source->isMix()) {
            throw ValidationException::withMessages(['type' => __('admin.products.mix_exists')]);
        }

        return DB::transaction(function () use ($source) {
            $source->load(ProductRelations::DETAIL);
            $copy = $this->save->handle($this->data($source));

            foreach ($source->getMedia('photos') as $media) {
                $media->copy($copy, 'photos');
            }

            return $copy->load(ProductRelations::DETAIL);
        });
    }

    private function data(Product $source): array
    {
        $name = collect($source->getTranslations('name'))
            ->map(fn (string $text, string $locale) => mb_substr($text, 0, 150 - mb_strlen(self::SUFFIX[$locale] ?? '')).(self::SUFFIX[$locale] ?? ''))
            ->only(Locale::values())->all();
        $constructor = $source->isConstructor();

        return [
            'type' => $source->type->value,
            'category_id' => $source->category_id,
            'categories' => $source->categories->pluck('id')->all(),
            'tags' => $source->tags->pluck('id')->all(),
            'name' => $name,
            'description' => $source->getTranslations('description'),
            'is_active' => false,
            'is_new' => $source->is_new,
            'is_bestseller' => $source->is_bestseller,
            'audience' => $source->audience->value,
            'partner_min_qty' => $source->partner_min_qty,
            'partner_qty_step' => $source->partner_qty_step,
            'sale_percent' => $source->sale_percent,
            'sale_starts_on' => $source->sale_starts_on?->toDateString(),
            'sale_ends_on' => $source->sale_ends_on?->toDateString(),
            'attributes' => $source->attributeValues->groupBy('attribute_id')->map(fn ($rows, $id) => [
                'attribute_id' => (int) $id,
                'value_ids' => $rows->pluck('attribute_value_id')->filter()->values()->all(),
                'number' => $rows->firstWhere('number', '!==', null)?->number,
            ])->values()->all(),
            'components' => $source->components->map(fn ($c) => ['stock_item_id' => $c->stock_item_id, 'quantity' => $c->quantity])->all(),
            ...($constructor ? [
                'stems_min' => $source->stems_min,
                'stems_max' => $source->stems_max,
                'stems_step' => $source->stems_step,
                'stems_default' => $source->stems_default,
                'stems_presets' => $source->stems_presets ?? [],
                'stem_options' => $source->stemOptions->map(fn (ProductStemOption $o) => [
                    'height' => $o->height, 'stem_price' => $o->stem_price, 'stock_item_id' => $o->stock_item_id, 'is_default' => $o->is_default, 'is_active' => $o->is_active,
                ])->all(),
                'packagings' => $source->packagings->map(fn ($p) => ['id' => $p->id, 'is_default' => (bool) $p->pivot->is_default])->all(),
            ] : [
                'price' => $source->price,
            ]),
            'colors' => $source->colors->map(fn (ProductColor $c) => ['flower_color_id' => $c->flower_color_id])->all(),
        ];
    }
}
