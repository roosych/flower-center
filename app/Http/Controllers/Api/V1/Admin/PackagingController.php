<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Actions\Catalog\Reorder;
use App\Enums\Permission;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\Catalog\SavePackagingRequest;
use App\Http\Resources\V1\PackagingResource;
use App\Models\Packaging;
use App\Support\CatalogCache;
use App\Support\Translations;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;

/** The wrappings constructor bouquets offer (ribbon, Korean paper, box), with their price and photo. */
class PackagingController extends Controller
{
    public function index(): AnonymousResourceCollection
    {
        Gate::authorize(Permission::ProductsView->value);

        return PackagingResource::collection(Packaging::query()->with('media')->withCount('products')->orderBy('position')->get());
    }

    public function store(SavePackagingRequest $request): JsonResponse
    {
        $packaging = new Packaging($request->safe()->except('name'));
        $packaging->setTranslations('name', Translations::clean($request->validated('name')))->save();

        return (new PackagingResource($packaging->load('media')->loadCount('products')))->response()->setStatusCode(201);
    }

    public function update(SavePackagingRequest $request, Packaging $packaging): PackagingResource
    {
        $packaging->fill($request->safe()->except('name'));
        if ($request->has('name')) {
            $packaging->setTranslations('name', Translations::clean($request->validated('name')));
        }
        $packaging->save();
        // Constructors that offer it now cost differently by default.
        $packaging->products()->each(fn ($product) => $product->refreshBasePrice());

        return new PackagingResource($packaging->load('media')->loadCount('products'));
    }

    /** A packaging still offered by products is removed from them too. */
    public function destroy(Packaging $packaging): Response
    {
        Gate::authorize(Permission::ProductsUpdate->value);
        $products = $packaging->products()->get();
        $packaging->delete();
        $products->each(fn ($product) => $product->unsetRelation('packagings')->refreshBasePrice());

        return response()->noContent();
    }

    public function reorder(Request $request, Reorder $reorder): Response
    {
        Gate::authorize(Permission::ProductsUpdate->value);
        $data = $request->validate(['ids' => ['required', 'array', 'min:1'], 'ids.*' => ['integer', 'distinct']]);
        $reorder->handle(Packaging::query(), $data['ids']);

        return response()->noContent();
    }

    /** A square photo, from 400×400. */
    public function uploadImage(Request $request, Packaging $packaging): PackagingResource
    {
        Gate::authorize(Permission::ProductsUpdate->value);
        $request->validate(['image' => ['required', 'image', 'mimes:jpeg,png,webp', 'max:8192', 'dimensions:min_width=400,min_height=400']]);
        $packaging->addMediaFromRequest('image')->toMediaCollection('image');
        CatalogCache::forget();

        return new PackagingResource($packaging->load('media')->loadCount('products'));
    }

    public function deleteImage(Packaging $packaging): Response
    {
        Gate::authorize(Permission::ProductsUpdate->value);
        $packaging->clearMediaCollection('image');
        CatalogCache::forget();

        return response()->noContent();
    }
}
