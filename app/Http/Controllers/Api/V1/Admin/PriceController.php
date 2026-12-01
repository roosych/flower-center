<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Actions\Catalog\CheckPrices;
use App\Enums\Permission;
use App\Enums\ProductType;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\Catalog\CheckPricesRequest;
use App\Models\Packaging;
use App\Models\PriceCheck;
use App\Models\Product;
use App\Models\ProductStemOption;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Gate;

/**
 * The daily price check: every price the shop sets on one page — bouquets and add-ons, flowers by the stem per
 * height, wrappings — to be looked over, changed in place and marked checked.
 */
class PriceController extends Controller
{
    public function index(): JsonResponse
    {
        Gate::authorize(Permission::ProductsView->value);

        // The mixed bouquet has no price of its own: it is what its flowers cost.
        $products = Product::query()->where('type', '!=', ProductType::Mix->value)
            ->with(['category:id,name,parent_id', 'category.parent:id,name', 'media', 'stemOptions' => fn ($q) => $q->orderBy('height')])
            ->orderByRaw("case type when 'addon' then 1 else 0 end")->orderBy('position')->get();
        $last = PriceCheck::last();

        return response()->json(['data' => [
            'products' => $products->map(fn (Product $p) => [
                'id' => $p->id,
                'type' => $p->type,
                'name' => $p->getTranslations('name'),
                'sku' => $p->sku,
                'photo' => $p->getFirstMedia('photos')?->getUrl('thumb'),
                'category' => $p->category ? [
                    'id' => $p->category->id,
                    'name' => $p->category->getTranslations('name'),
                    'parent' => $p->category->parent?->getTranslations('name'),
                ] : null,
                'is_active' => $p->is_active,
                'audience' => $p->audience,
                'sale_percent' => $p->saleIsOn() ? $p->sale_percent : null,
                'price' => $p->isConstructor() ? null : (int) $p->price,
                'stems' => $p->isConstructor() ? $p->stemOptions->map(fn (ProductStemOption $o) => [
                    'id' => $o->id, 'name' => $o->names(), 'price' => (int) $o->stem_price, 'is_active' => $o->is_active, 'is_default' => $o->is_default,
                ])->values() : null,
            ]),
            'packagings' => Packaging::query()->orderBy('position')->get()->map(fn (Packaging $k) => [
                'id' => $k->id, 'name' => $k->getTranslations('name'), 'price' => (int) $k->price, 'is_active' => $k->is_active,
            ]),
            'today' => PriceCheck::today(),
            'last' => $last?->summary(),
        ]]);
    }

    /** Saves what changed and marks today checked. */
    public function check(CheckPricesRequest $request, CheckPrices $check): JsonResponse
    {
        return response()->json(['data' => $check->handle($request->validated('prices'), $request->user())->summary()], 201);
    }

    /** The last checks, newest first, with what each changed. */
    public function checks(): JsonResponse
    {
        Gate::authorize(Permission::ProductsView->value);

        return response()->json(['data' => PriceCheck::query()->with('user:id,name')->latest('id')->limit(30)->get()->map->summary()]);
    }
}
