<?php

namespace App\Actions\Catalog;

use App\Models\Packaging;
use App\Models\PriceCheck;
use App\Models\Product;
use App\Models\ProductStemOption;
use App\Models\User;
use App\Support\CatalogCache;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Saves the prices changed during the daily check and records the check: a bouquet's or an add-on's price, a stem
 * height's price per stem, a wrapping's price. Products whose price moved get their `base_price` recomputed (a
 * wrapping moves every flower it goes with). Prices sent unchanged are not counted.
 */
class CheckPrices
{
    /** @param  list<array{kind: string, id: int, price: int}>  $prices */
    public function handle(array $prices, User $by): PriceCheck
    {
        return DB::transaction(function () use ($prices, $by) {
            $changes = [];
            $touched = collect();

            foreach ($prices as $i => $row) {
                $price = (int) $row['price'];
                [$model, $field, $name, $products] = $this->target($row, $i);
                $old = (int) $model->{$field};
                if ($old === $price) {
                    continue;
                }
                $model->{$field} = $price;
                $model->save();
                $changes[] = ['kind' => $row['kind'], 'id' => (int) $row['id'], 'name' => $name, 'old' => $old, 'new' => $price];
                $touched = $touched->merge($products);
            }

            Product::query()->whereKey($touched->unique()->all())->get()->each->refreshBasePrice();
            if ($changes !== []) {
                CatalogCache::forget();
            }

            return PriceCheck::query()->create(['user_id' => $by->id, 'checked_on' => PriceCheck::today(), 'items' => $changes])->load('user:id,name');
        });
    }

    /** @return array{0: Model, 1: string, 2: array<string, string>, 3: list<int>} */
    private function target(array $row, int $i): array
    {
        $missing = fn () => throw ValidationException::withMessages(["prices.{$i}.id" => __('validation.exists', ['attribute' => 'id'])]);

        switch ($row['kind']) {
            case 'product':
                $product = Product::query()->find($row['id']) ?? $missing();
                // A flower by the stem is priced by its heights, the mixed bouquet by its flowers.
                if ($product->isConstructor() || $product->isMix()) {
                    $missing();
                }

                return [$product, 'price', $product->getTranslations('name'), [$product->id]];
            case 'stem':
                $option = ProductStemOption::query()->find($row['id']) ?? $missing();
                $product = Product::query()->find($option->product_id) ?? $missing();
                $names = $option->names();

                return [$option, 'stem_price', collect($product->getTranslations('name'))->map(fn ($n, $l) => "{$n}, ".($names[$l] ?? $names['az']))->all(), [$product->id]];
            default:
                $packaging = Packaging::query()->find($row['id']) ?? $missing();

                return [$packaging, 'price', $packaging->getTranslations('name'), $packaging->products()->pluck('products.id')->all()];
        }
    }
}
