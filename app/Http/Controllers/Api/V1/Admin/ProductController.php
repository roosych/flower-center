<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Actions\Catalog\CopyProduct;
use App\Actions\Catalog\ProductRelations;
use App\Actions\Catalog\Reorder;
use App\Actions\Catalog\SaveProductAction;
use App\Enums\Permission;
use App\Enums\ProductType;
use App\Http\Controllers\Concerns\PaginatesLists;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\Catalog\SaveProductRequest;
use App\Http\Resources\V1\ProductResource;
use App\Models\Product;
use App\Support\CatalogCache;
use App\Support\TextSearch;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Spatie\MediaLibrary\MediaCollections\Models\Media;
use Spatie\QueryBuilder\AllowedFilter;
use Spatie\QueryBuilder\AllowedSort;
use Spatie\QueryBuilder\QueryBuilder;

/** Bouquets, constructors and add-ons, with their photos. Money in qəpik. */
class ProductController extends Controller
{
    use PaginatesLists;

    /**
     * Filters: `filter[search]` (name in any language, SKU), `filter[type]`, `filter[category]` (main or further),
     * `filter[tag]`, `filter[is_active]`, `filter[on_sale]`, `filter[trashed]` (with|only).
     * Sort: `sort=position|name|base_price|-created_at`.
     */
    public function index(Request $request): AnonymousResourceCollection
    {
        Gate::authorize(Permission::ProductsView->value);

        $products = QueryBuilder::for(Product::class, $request)
            ->with(ProductRelations::LIST)
            ->allowedFilters(
                AllowedFilter::callback('search', fn (Builder $q, $value) => $q->where(fn (Builder $w) => $w
                    ->whereRaw("name->>'az' ilike ?", [TextSearch::like(TextSearch::typed($value))])
                    ->orWhereRaw("name->>'ru' ilike ?", [TextSearch::like(TextSearch::typed($value))])
                    ->orWhere('sku', 'ilike', TextSearch::like(TextSearch::typed($value)))))->delimiter(''),
                AllowedFilter::exact('type'),
                AllowedFilter::callback('category', fn (Builder $q, $id) => $q->where(fn (Builder $w) => $w
                    ->where('category_id', $id)
                    ->orWhereHas('categories', fn (Builder $c) => $c->whereKey($id))
                    // A top category shows its subcategories' products too.
                    ->orWhereHas('category', fn (Builder $c) => $c->where('parent_id', $id)))),
                AllowedFilter::callback('tag', fn (Builder $q, $id) => $q->whereHas('tags', fn (Builder $t) => $t->whereKey($id))),
                AllowedFilter::exact('is_active'),
                AllowedFilter::callback('on_sale', fn (Builder $q, $value) => $value ? $q->whereNotNull('sale_percent') : $q->whereNull('sale_percent')),
                AllowedFilter::trashed(),
            )
            ->allowedSorts(
                'position', 'base_price', 'created_at',
                AllowedSort::callback('name', fn (Builder $q, bool $descending) => $q->orderByRaw("name->>'az' ".($descending ? 'desc' : 'asc'))),
            )
            ->defaultSort('-created_at')
            ->paginate($this->perPage($request))
            ->withQueryString();

        return ProductResource::collection($products);
    }

    public function store(SaveProductRequest $request, SaveProductAction $save): JsonResponse
    {
        return (new ProductResource($save->handle($request->validated())))->detail()->response()->setStatusCode(201);
    }

    /**
     * Which flowers the mixed bouquet would offer from these categories (`?categories=1,2`), as on the site:
     * the product form shows them while the categories are being picked.
     */
    public function mixFlowers(Request $request): JsonResponse
    {
        Gate::authorize(Permission::ProductsView->value);
        $roots = array_values(array_filter(array_map('intval', explode(',', TextSearch::typed($request->query('categories'))))));
        $flowers = $roots === [] ? collect() : Product::flowersIn($roots)->with(['media', 'stemOptions'])->limit(200)->get();

        return response()->json(['data' => $flowers->map(fn (Product $f) => [
            'id' => $f->id,
            'name' => $f->getTranslations('name'),
            'sku' => $f->sku,
            'photo' => $f->getFirstMedia('photos')?->getUrl('thumb'),
            // From: the cheapest height on sale now.
            'stem_price' => $f->stemOptions->where('is_active', true)->min('stem_price'),
            'sale_percent' => $f->saleIsOn() ? $f->sale_percent : null,
        ])]);
    }

    public function show(Product $product): ProductResource
    {
        Gate::authorize(Permission::ProductsView->value);

        return (new ProductResource($product->load(ProductRelations::DETAIL)))->detail();
    }

    public function update(SaveProductRequest $request, Product $product, SaveProductAction $save): ProductResource
    {
        return (new ProductResource($save->handle($request->validated(), $product)))->detail();
    }

    /** A copy to change a little: hidden, with its own article and address (see CopyProduct). */
    public function copy(Product $product, CopyProduct $copy): JsonResponse
    {
        Gate::authorize(Permission::ProductsCreate->value);

        return (new ProductResource($copy->handle($product)))->detail()->response()->setStatusCode(201);
    }

    /** To the trash: off the storefront, orders keep it. */
    public function destroy(Product $product): Response
    {
        Gate::authorize(Permission::ProductsDelete->value);
        $product->delete();

        return response()->noContent();
    }

    public function restore(int $product): ProductResource
    {
        Gate::authorize(Permission::ProductsDelete->value);
        $model = Product::onlyTrashed()->findOrFail($product);
        // One mixed bouquet: an old one does not come back beside the new.
        if ($model->isMix() && Product::query()->where('type', ProductType::Mix->value)->exists()) {
            throw ValidationException::withMessages(['type' => __('admin.products.mix_exists')]);
        }
        $model->restore();

        return (new ProductResource($model->load(ProductRelations::DETAIL)))->detail();
    }

    /** `{"type": "addon", "ids": [...]}`: every product of that type in the new order (add-ons are offered in it). */
    public function reorder(Request $request, Reorder $reorder): Response
    {
        Gate::authorize(Permission::ProductsUpdate->value);
        $data = $request->validate([
            'type' => ['required', Rule::enum(ProductType::class)],
            'ids' => ['required', 'array', 'min:1'],
            'ids.*' => ['integer', 'distinct'],
        ]);
        $reorder->handle(Product::query()->where('type', $data['type']), $data['ids']);

        return response()->noContent();
    }

    /** Adds one photo at the end (JPEG, PNG or WebP up to 10 MB, from 800×1000: portrait 4:5 looks best). */
    public function uploadPhoto(Request $request, Product $product): ProductResource
    {
        Gate::authorize(Permission::ProductsUpdate->value);
        $request->validate(['image' => ['required', 'image', 'mimes:jpeg,png,webp', 'max:10240', 'dimensions:min_width=600,min_height=600']]);

        $product->addMediaFromRequest('image')
            ->withCustomProperties(['alt' => $product->getTranslations('name')])
            ->toMediaCollection('photos');
        activity()->performedOn($product)->event('updated')->log('photos');
        CatalogCache::forget();

        return (new ProductResource($product->load(ProductRelations::DETAIL)))->detail();
    }

    public function deletePhoto(Product $product, int $media): Response
    {
        Gate::authorize(Permission::ProductsUpdate->value);
        $photo = $product->getMedia('photos')->firstWhere('id', $media) ?? abort(404);
        $photo->delete();
        CatalogCache::forget();

        return response()->noContent();
    }

    /** `{"ids": [...]}`: all the product's photos in the new order; the first becomes the main one. */
    public function reorderPhotos(Request $request, Product $product): Response
    {
        Gate::authorize(Permission::ProductsUpdate->value);
        $data = $request->validate(['ids' => ['required', 'array'], 'ids.*' => ['integer', 'distinct']]);
        $own = $product->getMedia('photos')->pluck('id')->sort()->values()->all();
        abort_unless(collect($data['ids'])->sort()->values()->all() === $own, 422, __('admin.reorder_mismatch'));

        DB::transaction(fn () => Media::setNewOrder($data['ids']));
        CatalogCache::forget();

        return response()->noContent();
    }
}
