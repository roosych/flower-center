<?php

namespace App\Support\Stock;

use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\ProductStemOption;

/**
 * What a product takes from the stock: its components for every piece, and for a flower by the stem the stems of
 * the chosen height plus the chosen wrapping; for the mixed bouquet the stems of each of its flowers at their heights
 * plus its wrapping. A product nobody linked to the stock takes nothing.
 */
class Recipe
{
    public const RELATIONS = ['components', 'stemOptions', 'packagings'];

    /**
     * @param  array<string, mixed>|null  $choice  a constructor's choice as an order line keeps it
     * @return array<int, int> stock item id → how many
     */
    public function forLine(Product $product, ?array $choice, int $quantity): array
    {
        $needs = [];
        $add = function (?int $item, int $count) use (&$needs) {
            if ($item !== null && $count > 0) {
                $needs[$item] = ($needs[$item] ?? 0) + $count;
            }
        };

        foreach ($product->components as $component) {
            $add($component->stock_item_id, $component->quantity * $quantity);
        }
        if ($product->isConstructor() && $choice !== null) {
            $height = $product->stemOptions->firstWhere('id', $choice['stem_option_id'] ?? null);
            $add($height?->stock_item_id, (int) ($choice['stems'] ?? 0) * $quantity);
            $packaging = $product->packagings->firstWhere('id', $choice['packaging_id'] ?? null);
            $add($packaging?->stock_item_id, $quantity);
        }
        if ($product->isMix() && $choice !== null) {
            $flowers = collect($choice['flowers'] ?? []);
            $items = ProductStemOption::query()->whereKey($flowers->pluck('stem_option_id')->filter())->pluck('stock_item_id', 'id');
            foreach ($flowers as $flower) {
                $add($items[$flower['stem_option_id'] ?? 0] ?? null, (int) ($flower['stems'] ?? 0) * $quantity);
            }
            $packaging = $product->packagings->firstWhere('id', $choice['packaging_id'] ?? null);
            $add($packaging?->stock_item_id, $quantity);
        }

        return $needs;
    }

    /** @return array<int, int> */
    public function forOrder(Order $order): array
    {
        $order->loadMissing(['items.product' => fn ($q) => $q->with(self::RELATIONS)]);
        $needs = [];
        $order->items->each(function (OrderItem $item) use (&$needs) {
            if ($item->product === null) {
                return;
            }
            foreach ($this->forLine($item->product, $item->choice, $item->quantity) as $id => $count) {
                $needs[$id] = ($needs[$id] ?? 0) + $count;
            }
        });

        return $needs;
    }
}
