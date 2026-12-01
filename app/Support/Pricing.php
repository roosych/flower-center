<?php

namespace App\Support;

use App\Enums\DiscountSource;
use App\Enums\ProductType;
use App\Models\Packaging;
use App\Models\Product;
use App\Models\ProductStemOption;
use Illuminate\Support\Collection;
use Illuminate\Validation\ValidationException;

/**
 * What a product costs, in qəpik, the one place that knows it: the storefront shows it, the order will charge it.
 *
 * A bouquet or an add-on has its price. A flower by the stem costs stems × the price per stem of the chosen height,
 * plus the chosen wrapping. A sale takes its percent off
 * the whole and is rounded to whole manats (96 ₼, not 95.87 ₼).
 *
 * The mixed bouquet is the sum of its flowers, each stems × its height's price with that flower's own sale, plus
 * the wrapping; with a sale on any of them the whole is rounded to whole manats, and its percent is what the
 * bouquet saves in all. It has no sale of its own and is not sold to partners.
 *
 * A partner gets its price group's percent off the retail price (to the qəpik: wholesale sums are exact), or
 * the retail sale when that is lower: the two never add up.
 */
class Pricing
{
    /** What a constructor is priced with. */
    public const RELATIONS = ['stemOptions', 'packagings'];

    /**
     * @param  array{stem_option_id?: ?int, stems?: ?int, packaging_id?: ?int}  $choice  empty: the default choice
     * @param  ?int  $partnerPercent  the partner's group discount; null for a retail customer
     * @return array{base: int, price: int, sale_percent: ?int, discount_source: ?DiscountSource, stems: ?int}
     */
    public function quote(Product $product, array $choice = [], ?\DateTimeInterface $day = null, ?int $partnerPercent = null): array
    {
        if ($product->isMix()) {
            return $this->mix($product, $choice, $day);
        }

        $stems = null;
        if ($product->isConstructor()) {
            $stems = (int) ($choice['stems'] ?? $product->stems_default ?? $product->stems_min ?? 1);
            if ($stems < (int) $product->stems_min || ($product->stems_max && $stems > $product->stems_max)) {
                throw ValidationException::withMessages(['stems' => __('admin.products.stems_out_of_range', ['min' => $product->stems_min, 'max' => $product->stems_max])]);
            }

            $option = $this->option($product->stemOptions, $choice['stem_option_id'] ?? null, 'stem_option_id');
            $packaging = $this->packaging($product->packagings, $choice['packaging_id'] ?? null);
            $base = $stems * (int) $option?->stem_price + (int) $packaging?->price;
        } else {
            $base = (int) $product->price;
        }

        $sale = $product->saleIsOn($day) ? $product->sale_percent : null;
        $price = $sale ? (int) (round($base * (100 - $sale) / 100 / 100) * 100) : $base;
        $source = $sale ? DiscountSource::Sale : null;

        if ($partnerPercent) {
            $wholesale = (int) round($base * (100 - $partnerPercent) / 100);
            if ($wholesale < $price) {
                [$price, $sale, $source] = [$wholesale, $partnerPercent, DiscountSource::Partner];
            }
        }

        return ['base' => $base, 'price' => $price, 'sale_percent' => $sale, 'discount_source' => $source, 'stems' => $stems];
    }

    /**
     * The mixed bouquet: `flowers` [{product_id, stem_option_id?, stems}] and `packaging_id`; none chosen — the
     * cheapest it can be (the cheapest flower on sale at its cheapest height, the fewest stems), for the catalogue.
     * Besides the sums it gives the flowers as priced (`flowers`: product, option, stems, base, sale_percent)
     * and the wrapping.
     *
     * @param  array{flowers?: list<array{product_id: int, stem_option_id?: ?int, stems: int}>, packaging_id?: ?int}  $choice
     * @return array{base: int, price: int, sale_percent: ?int, discount_source: ?DiscountSource, stems: int, flowers: list<array<string, mixed>>, packaging: ?Packaging}
     */
    public function mix(Product $product, array $choice = [], ?\DateTimeInterface $day = null): array
    {
        $rows = [];
        if (empty($choice['flowers'])) {
            $cheapest = null;
            foreach ($product->mixFlowers()->with('stemOptions')->get() as $flower) {
                foreach ($flower->stemOptions->where('is_active', true) as $option) {
                    if ($cheapest === null || $option->stem_price < $cheapest[1]->stem_price) {
                        $cheapest = [$flower, $option];
                    }
                }
            }
            if ($cheapest !== null) {
                $rows[] = ['product' => $cheapest[0], 'option' => $cheapest[1], 'stems' => max(1, (int) $product->stems_min)];
            }
        } else {
            $flowers = Product::query()->whereKey(collect($choice['flowers'])->pluck('product_id'))
                ->where('type', ProductType::Constructor->value)->with('stemOptions')->get()->keyBy('id');
            foreach (array_values($choice['flowers']) as $i => $row) {
                $flower = $flowers->get($row['product_id'] ?? null)
                    ?? throw ValidationException::withMessages(["flowers.{$i}.product_id" => __('admin.orders.product_unavailable')]);
                $option = $this->option($flower->stemOptions, $row['stem_option_id'] ?? null, "flowers.{$i}.stem_option_id");
                $rows[] = ['product' => $flower, 'option' => $option, 'stems' => max(1, (int) ($row['stems'] ?? 1))];
            }
        }

        $stems = array_sum(array_column($rows, 'stems'));
        if ($stems < (int) $product->stems_min || ($product->stems_max && $stems > $product->stems_max)) {
            throw ValidationException::withMessages(['flowers' => __('admin.products.stems_out_of_range', ['min' => $product->stems_min, 'max' => $product->stems_max])]);
        }
        $packaging = $this->packaging($product->packagings, $choice['packaging_id'] ?? null);

        $base = (int) $packaging?->price;
        $exact = (float) $base;
        $onSale = false;
        foreach ($rows as &$row) {
            $row['base'] = $row['stems'] * (int) $row['option']?->stem_price;
            $row['sale_percent'] = $row['product']->saleIsOn($day) ? $row['product']->sale_percent : null;
            $base += $row['base'];
            $exact += $row['sale_percent'] ? $row['base'] * (100 - $row['sale_percent']) / 100 : $row['base'];
            $onSale = $onSale || $row['sale_percent'];
        }
        unset($row);

        $price = $onSale ? (int) (round($exact / 100) * 100) : $base;
        $sale = $price < $base ? max(1, (int) round(($base - $price) * 100 / $base)) : null;

        return [
            'base' => $base,
            'price' => min($price, $base),
            'sale_percent' => $sale,
            'discount_source' => $sale ? DiscountSource::Sale : null,
            'stems' => $stems,
            'flowers' => $rows,
            'packaging' => $packaging,
        ];
    }

    /** A height: the chosen one, else the default if on, else the first on, else the first. */
    public function option(Collection $options, ?int $id, string $field): ?ProductStemOption
    {
        if ($options->isEmpty()) {
            return null;
        }
        if ($id !== null) {
            return $options->firstWhere('id', $id) ?? throw ValidationException::withMessages([$field => __('admin.products.option_unknown')]);
        }

        return $options->first(fn ($o) => $o->is_default && $o->is_active) ?? $options->firstWhere('is_active', true) ?? $options->first();
    }

    /**
     * A wrapping: the chosen one, else the default if on, else the first on; none when all are off. One switched
     * off is not offered by default (the site does not show it); staff may still choose it, the site may not
     * (PriceOrder).
     */
    public function packaging(Collection $packagings, ?int $id): ?Packaging
    {
        if ($id !== null) {
            return $packagings->firstWhere('id', $id) ?? throw ValidationException::withMessages(['packaging_id' => __('admin.products.option_unknown')]);
        }

        return $packagings->first(fn (Packaging $p) => $p->pivot->is_default && $p->is_active) ?? $packagings->firstWhere('is_active', true);
    }
}
