<?php

namespace App\Actions\Catalog;

use App\Enums\ProductAudience;
use App\Enums\ProductType;
use App\Models\Product;
use App\Support\Pricing;
use Illuminate\Support\Facades\DB;

/**
 * Creates or changes a product. Names, slugs and SEO are saved like any storefront page (SaveShowcase);
 * each list that is sent replaces the stored one (the stock composition too); then `base_price` is recomputed.
 */
class SaveProductAction
{
    private const OWN = [
        'type', 'category_id', 'sku', 'price', 'sale_percent', 'sale_starts_on', 'sale_ends_on',
        'stems_min', 'stems_max', 'stems_step', 'stems_default', 'stems_presets', 'mix_kinds_max', 'is_new', 'is_bestseller',
        'audience', 'partner_min_qty', 'partner_qty_step',
    ];

    public function __construct(private SaveShowcase $page) {}

    public function handle(array $data, ?Product $product = null): Product
    {
        return DB::transaction(function () use ($data, $product) {
            $product ??= new Product;
            if (array_key_exists('stems_presets', $data)) {
                $data['stems_presets'] = collect($data['stems_presets'])->map(fn ($n) => (int) $n)->sort()->values()->all() ?: null;
            }
            if (! $product->exists && ($data['type'] ?? null) === 'constructor') {
                $data['stems_step'] ??= 1;
            }
            if (($data['type'] ?? $product->type?->value) === ProductType::Mix->value) {
                $data['audience'] = ProductAudience::Retail->value;
            }
            $this->page->handle($product, $data, self::OWN);

            if (array_key_exists('categories', $data)) {
                $product->categories()->sync(array_diff($data['categories'], [$product->category_id]));
            }
            if (array_key_exists('tags', $data)) {
                $product->tags()->sync($data['tags']);
            }
            if (array_key_exists('attributes', $data)) {
                $this->syncAttributes($product, $data['attributes']);
            }
            if (array_key_exists('stem_options', $data)) {
                $this->syncOptions($product->stemOptions(), $data['stem_options'], fn (array $row) => [
                    'height' => (int) $row['height'],
                    'stem_price' => $row['stem_price'],
                    'stock_item_id' => $row['stock_item_id'] ?? null,
                    'is_default' => (bool) ($row['is_default'] ?? false),
                    'is_active' => (bool) ($row['is_active'] ?? true),
                ]);
            }
            if (array_key_exists('colors', $data)) {
                $this->syncOptions($product->colors(), $data['colors'], fn (array $row) => [
                    'flower_color_id' => (int) $row['flower_color_id'],
                ]);
            }
            if (array_key_exists('packagings', $data)) {
                $product->packagings()->sync(collect($data['packagings'])->values()->mapWithKeys(fn (array $row, int $i) => [
                    $row['id'] => ['is_default' => (bool) ($row['is_default'] ?? false), 'position' => $i + 1],
                ])->all());
            }

            if (array_key_exists('mix_categories', $data)) {
                $product->mixCategories()->sync($data['mix_categories']);
            }
            if (array_key_exists('components', $data)) {
                $product->components()->delete();
                foreach (array_values($data['components']) as $i => $row) {
                    $product->components()->create(['stock_item_id' => $row['stock_item_id'], 'quantity' => $row['quantity'], 'position' => $i]);
                }
            }
            foreach (Pricing::RELATIONS as $relation) {
                $product->unsetRelation($relation);
            }
            $product->refreshBasePrice();

            return $product->load(ProductRelations::DETAIL);
        });
    }

    private function syncAttributes(Product $product, array $rows): void
    {
        $product->attributeValues()->delete();
        foreach ($rows as $row) {
            if (array_key_exists('number', $row) && $row['number'] !== null) {
                $product->attributeValues()->create(['attribute_id' => $row['attribute_id'], 'number' => $row['number']]);
            }
            foreach ($row['value_ids'] ?? [] as $valueId) {
                $product->attributeValues()->create(['attribute_id' => $row['attribute_id'], 'attribute_value_id' => $valueId]);
            }
        }
    }

    /** Rows with an id of this product are changed, others added, the missing removed; the order is as sent. */
    private function syncOptions($relation, array $rows, \Closure $fields): void
    {
        $existing = (clone $relation)->pluck('id')->all();
        $keep = collect($rows)->pluck('id')->filter(fn ($id) => in_array($id, $existing, true))->all();
        (clone $relation)->whereNotIn('id', $keep)->delete();

        foreach (array_values($rows) as $i => $row) {
            $values = [...$fields($row), 'position' => $i + 1];
            if (isset($row['id']) && in_array($row['id'], $keep, true)) {
                (clone $relation)->whereKey($row['id'])->first()->fill($values)->save();
            } else {
                $relation->create($values);
            }
        }
    }
}
