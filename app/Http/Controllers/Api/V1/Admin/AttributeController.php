<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Actions\Catalog\Reorder;
use App\Actions\Catalog\SaveAttributeAction;
use App\Enums\Permission;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\Catalog\SaveAttributeRequest;
use App\Http\Resources\V1\AttributeResource;
use App\Models\Attribute;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;

/** Product characteristics (colour, height, …) with their values: the storefront filters and the product card. */
class AttributeController extends Controller
{
    /** All of them in their order, each with its values. */
    public function index(): AnonymousResourceCollection
    {
        Gate::authorize(Permission::AttributesView->value);

        return AttributeResource::collection(Attribute::query()->with('values')->orderBy('position')->orderBy('id')->get());
    }

    public function store(SaveAttributeRequest $request, SaveAttributeAction $save): JsonResponse
    {
        return (new AttributeResource($save->handle($request->validated())))->response()->setStatusCode(201);
    }

    public function show(Attribute $attribute): AttributeResource
    {
        Gate::authorize(Permission::AttributesView->value);

        return new AttributeResource($attribute->load('values'));
    }

    /** `values`, when sent, is the whole list in its order (see SaveAttributeAction). */
    public function update(SaveAttributeRequest $request, Attribute $attribute, SaveAttributeAction $save): AttributeResource
    {
        return new AttributeResource($save->handle($request->validated(), $attribute));
    }

    public function destroy(Attribute $attribute): Response
    {
        Gate::authorize(Permission::AttributesDelete->value);
        $attribute->delete();

        return response()->noContent();
    }

    /** `{"ids": [...]}`: every attribute in the new order (the order of filters on the storefront). */
    public function reorder(Request $request, Reorder $reorder): Response
    {
        Gate::authorize(Permission::AttributesUpdate->value);
        $data = $request->validate(['ids' => ['required', 'array', 'min:1'], 'ids.*' => ['integer', 'distinct']]);
        $reorder->handle(Attribute::query(), $data['ids']);

        return response()->noContent();
    }
}
