<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Actions\Catalog\DeleteCategoryAction;
use App\Actions\Catalog\Reorder;
use App\Actions\Catalog\SaveShowcase;
use App\Enums\CategoryIcon;
use App\Enums\Permission;
use App\Http\Controllers\Concerns\ManagesShowcaseMedia;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\Catalog\SaveCategoryRequest;
use App\Http\Resources\V1\CategoryResource;
use App\Models\Category;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

/** The catalog tree: top categories and their subcategories, with photos, icons and SEO. */
class CategoryController extends Controller
{
    use ManagesShowcaseMedia;

    /**
     * The whole tree at once (a shop has tens of categories, not thousands): top categories in their order,
     * each followed by its subcategories. The panel builds the tree from `parent_id`.
     */
    public function index(): AnonymousResourceCollection
    {
        Gate::authorize(Permission::CategoriesView->value);

        $categories = Category::query()
            ->with(['seo', 'media'])
            ->withCount('children')
            ->get();

        $order = $categories->whereNull('parent_id')->sortBy([['position', 'asc'], ['id', 'asc']])->pluck('id')->flip();
        $sorted = $categories->sortBy(fn (Category $c) => [$order[$c->parent_id ?? $c->id] ?? PHP_INT_MAX, $c->parent_id === null ? 0 : 1, $c->position, $c->id])->values();

        return CategoryResource::collection($sorted)->additional(['meta' => ['icons' => CategoryIcon::values()]]);
    }

    public function store(SaveCategoryRequest $request, SaveShowcase $save): JsonResponse
    {
        $category = $save->handle(new Category, $request->validated(), ['parent_id']);

        return (new CategoryResource($category->loadCount('children')))->response()->setStatusCode(201);
    }

    public function show(Category $category): CategoryResource
    {
        Gate::authorize(Permission::CategoriesView->value);

        return new CategoryResource($category->load(['seo', 'media'])->loadCount('children'));
    }

    public function update(SaveCategoryRequest $request, Category $category, SaveShowcase $save): CategoryResource
    {
        return new CategoryResource($save->handle($category, $request->validated(), ['parent_id'])->loadCount('children'));
    }

    public function destroy(Category $category, DeleteCategoryAction $delete): Response
    {
        Gate::authorize(Permission::CategoriesDelete->value);
        $delete->handle($category);

        return response()->noContent();
    }

    /** `{"parent_id": null|id, "ids": [...]}`: every category of that level in the new order. */
    public function reorder(Request $request, Reorder $reorder): Response
    {
        Gate::authorize(Permission::CategoriesUpdate->value);
        $data = $request->validate([
            'parent_id' => ['present', 'nullable', 'integer', Rule::exists('categories', 'id')->whereNull('parent_id')],
            'ids' => ['required', 'array', 'min:1'],
            'ids.*' => ['integer', 'distinct'],
        ]);
        $reorder->handle(Category::query()->where('parent_id', $data['parent_id']), $data['ids']);

        return response()->noContent();
    }

    /** `image` (square, home page and menu tiles) or `banner` (wide, top of the category page). */
    public function uploadMedia(Request $request, Category $category, string $collection): CategoryResource
    {
        Gate::authorize(Permission::CategoriesUpdate->value);
        $this->storeShowcaseMedia($request, $category, $collection);

        return new CategoryResource($category->load(['seo', 'media'])->loadCount('children'));
    }

    public function deleteMedia(Category $category, string $collection): Response
    {
        Gate::authorize(Permission::CategoriesUpdate->value);
        $this->removeShowcaseMedia($category, $collection);

        return response()->noContent();
    }
}
