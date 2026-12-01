<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Actions\Catalog\Reorder;
use App\Actions\Catalog\SaveShowcase;
use App\Enums\Permission;
use App\Enums\TagType;
use App\Http\Controllers\Concerns\ManagesShowcaseMedia;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\Catalog\SaveTagRequest;
use App\Http\Resources\V1\TagResource;
use App\Models\Tag;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

/** Occasions and recipient collections: product groups across categories, each with its own page. */
class TagController extends Controller
{
    use ManagesShowcaseMedia;

    /** All of them in their order (a shop has tens); `?type=occasion|recipient` for one kind. */
    public function index(Request $request): AnonymousResourceCollection
    {
        Gate::authorize(Permission::TagsView->value);
        $request->validate(['type' => ['sometimes', Rule::enum(TagType::class)]]);

        $tags = Tag::query()
            ->with(['seo', 'media'])
            ->when($request->query('type'), fn ($q, $type) => $q->where('type', $type))
            ->orderBy('type')->orderBy('position')->orderBy('id')
            ->get();

        return TagResource::collection($tags);
    }

    public function store(SaveTagRequest $request, SaveShowcase $save): JsonResponse
    {
        return (new TagResource($save->handle(new Tag, $request->validated(), ['type'])))->response()->setStatusCode(201);
    }

    public function show(Tag $tag): TagResource
    {
        Gate::authorize(Permission::TagsView->value);

        return new TagResource($tag->load(['seo', 'media']));
    }

    public function update(SaveTagRequest $request, Tag $tag, SaveShowcase $save): TagResource
    {
        return new TagResource($save->handle($tag, $request->validated()));
    }

    public function destroy(Tag $tag): Response
    {
        Gate::authorize(Permission::TagsDelete->value);
        $tag->delete();

        return response()->noContent();
    }

    /** `{"type": "occasion", "ids": [...]}`: every tag of that kind in the new order. */
    public function reorder(Request $request, Reorder $reorder): Response
    {
        Gate::authorize(Permission::TagsUpdate->value);
        $data = $request->validate([
            'type' => ['required', Rule::enum(TagType::class)],
            'ids' => ['required', 'array', 'min:1'],
            'ids.*' => ['integer', 'distinct'],
        ]);
        $reorder->handle(Tag::query()->where('type', $data['type']), $data['ids']);

        return response()->noContent();
    }

    public function uploadMedia(Request $request, Tag $tag, string $collection): TagResource
    {
        Gate::authorize(Permission::TagsUpdate->value);
        $this->storeShowcaseMedia($request, $tag, $collection);

        return new TagResource($tag->load(['seo', 'media']));
    }

    public function deleteMedia(Tag $tag, string $collection): Response
    {
        Gate::authorize(Permission::TagsUpdate->value);
        $this->removeShowcaseMedia($tag, $collection);

        return response()->noContent();
    }
}
