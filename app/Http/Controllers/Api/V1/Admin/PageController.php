<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Actions\Catalog\Reorder;
use App\Actions\Pages\SavePage;
use App\Enums\Permission;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\Pages\SavePageRequest;
use App\Http\Resources\V1\PageResource;
use App\Models\Page;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Gate;

/** The site's text pages (delivery, about, policies), in the footer's order. */
class PageController extends Controller
{
    public function index(): AnonymousResourceCollection
    {
        Gate::authorize(Permission::PagesManage->value);

        return PageResource::collection(Page::query()->orderBy('position')->orderBy('id')->get());
    }

    public function show(Page $page): PageResource
    {
        Gate::authorize(Permission::PagesManage->value);

        return new PageResource($page->load('seo'));
    }

    public function store(SavePageRequest $request, SavePage $save): JsonResponse
    {
        return (new PageResource($save->handle(new Page, $request->validated())))->response()->setStatusCode(201);
    }

    public function update(SavePageRequest $request, Page $page, SavePage $save): PageResource
    {
        return new PageResource($save->handle($page, $request->validated()));
    }

    public function destroy(Page $page): Response
    {
        Gate::authorize(Permission::PagesManage->value);
        $page->delete();

        return response()->noContent();
    }

    public function reorder(Request $request, Reorder $reorder): Response
    {
        Gate::authorize(Permission::PagesManage->value);
        $data = $request->validate(['ids' => ['required', 'array', 'min:1'], 'ids.*' => ['integer', 'distinct']]);
        $reorder->handle(Page::query(), $data['ids']);
        // A query update: the model's own cache reset does not run.
        Cache::forget(Page::FOOTER_CACHE);

        return response()->noContent();
    }
}
