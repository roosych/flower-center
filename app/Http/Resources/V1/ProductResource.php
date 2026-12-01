<?php

namespace App\Http\Resources\V1;

use App\Enums\Locale;
use App\Models\Product;
use App\Models\ProductColor;
use App\Models\ProductStemOption;
use App\Support\Pricing;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Arr;

/**
 * A product as the admin panel shows it. In a list: the essentials and the main photo; with `detail()`:
 * everything the edit page needs. Money in qəpik.
 *
 * @mixin Product
 */
class ProductResource extends JsonResource
{
    private bool $detail = false;

    public function detail(): static
    {
        $this->detail = true;

        return $this;
    }

    public function toArray(Request $request): array
    {
        $photos = $this->getMedia('photos');
        // The sums only: a mixed bouquet's quote carries its flowers as models.
        $quote = Arr::only(app(Pricing::class)->quote($this->resource->loadMissing(Pricing::RELATIONS)), ['base', 'price', 'sale_percent', 'discount_source', 'stems']);

        return [
            'id' => $this->id,
            'type' => $this->type,
            'name' => $this->getTranslations('name'),
            'slug' => $this->getTranslations('slug'),
            'sku' => $this->sku,
            'category' => $this->category ? ['id' => $this->category->id, 'name' => $this->category->getTranslations('name')] : null,
            'price' => $this->price,
            // What the default choice costs today: before and after the sale.
            'quote' => $quote,
            'sale_percent' => $this->sale_percent,
            'sale_starts_on' => $this->sale_starts_on?->format('Y-m-d'),
            'sale_ends_on' => $this->sale_ends_on?->format('Y-m-d'),
            'is_active' => $this->is_active,
            'audience' => $this->audience,
            'partner_min_qty' => $this->partner_min_qty,
            'partner_qty_step' => $this->partner_qty_step,
            'is_new' => $this->is_new,
            'is_bestseller' => $this->is_bestseller,
            'photo' => $photos->first() ? new MediaResource($photos->first()) : null,
            'photos_count' => $photos->count(),
            'urls' => collect(Locale::cases())->mapWithKeys(fn (Locale $l) => [$l->value => $this->storefrontUrl($l)]),
            'deleted_at' => $this->deleted_at,
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
            ...($this->detail ? $this->details($photos) : []),
        ];
    }

    private function details($photos): array
    {
        return [
            'category_id' => $this->category_id,
            'categories' => $this->categories->pluck('id')->diff([$this->category_id])->values(),
            'tags' => $this->tags->pluck('id'),
            'description' => $this->getTranslations('description') ?: null,
            'seo_text' => $this->getTranslations('seo_text') ?: null,
            'seo' => [
                'title' => $this->seo?->title,
                'description' => $this->seo?->description,
                'noindex' => (bool) $this->seo?->noindex,
                'canonical_url' => $this->seo?->canonical_url,
            ],
            'photos' => MediaResource::collection($photos),
            'attributes' => $this->attributeValues->groupBy('attribute_id')->map(fn ($rows, $id) => [
                'attribute_id' => (int) $id,
                'value_ids' => $rows->pluck('attribute_value_id')->filter()->values(),
                'number' => $rows->firstWhere('number', '!==', null)?->number,
            ])->values(),
            'stems_min' => $this->stems_min,
            'stems_max' => $this->stems_max,
            'stems_step' => $this->stems_step,
            'stems_default' => $this->stems_default,
            'stems_presets' => $this->stems_presets ?? [],
            // The mixed bouquet: the categories its flowers come from, how many different ones at most.
            'mix_categories' => $this->isMix() ? $this->mixCategories->pluck('id')->values() : [],
            'mix_kinds_max' => $this->mix_kinds_max,
            'stem_options' => $this->stemOptions->map(fn (ProductStemOption $o) => [
                'id' => $o->id, 'height' => $o->height, 'name' => $o->names(), 'stem_price' => $o->stem_price, 'stock_item_id' => $o->stock_item_id, 'is_default' => $o->is_default, 'is_active' => $o->is_active,
            ]),
            'colors' => $this->colors->map(fn (ProductColor $c) => [
                'id' => $c->id, 'flower_color_id' => $c->flower_color_id, 'name' => $c->names(), 'color' => $c->hex(), 'is_active' => $c->is_active,
            ]),
            'packagings' => $this->packagings->map(fn ($p) => ['id' => $p->id, 'is_default' => (bool) $p->pivot->is_default]),
            'components' => $this->components->map(fn ($c) => ['stock_item_id' => $c->stock_item_id, 'quantity' => $c->quantity])->values(),
        ];
    }
}
